// Package ui serves immich-go's web interface (immich-go --ui): a local page
// to pick what to upload, see every flag with its description, start a run,
// and follow what immich-go is doing while it runs.
//
// The page talks to a small HTTP API on 127.0.0.1. Each run is this same
// executable started again with the chosen command and flags, plus
// --no-ui --log-type=JSON --log-file=…; the server tails that JSON log and
// streams the parsed events to the page with Server-Sent Events.
package ui

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/simulot/immich-go/app"
	"github.com/spf13/cobra"
)

//go:embed web
var webFS embed.FS

// Options configures the UI server.
type Options struct {
	Addr      string // host:port to listen on; 127.0.0.1 unless you know why
	NoBrowser bool   // don't open the page in the default browser
	Out       io.Writer
}

type server struct {
	schema   *Schema
	token    string
	bin      string
	home     string
	logDir   string
	histFile string

	mu      sync.Mutex
	runs    map[string]*Run
	order   []string
	history []Summary
}

// newServer prepares the UI state; home keeps settings, history and run logs.
func newServer(root *cobra.Command, token, home string) (*server, error) {
	bin, err := os.Executable()
	if err != nil {
		return nil, fmt.Errorf("can't find the immich-go executable: %w", err)
	}
	s := &server{
		schema: BuildSchema(root), token: token, bin: bin, home: home,
		logDir: filepath.Join(home, "logs"), histFile: filepath.Join(home, "history.json"), runs: map[string]*Run{},
	}
	if err := os.MkdirAll(s.logDir, 0o700); err != nil {
		return nil, err
	}
	s.loadHistory()
	return s, nil
}

// NewHandler returns the UI's HTTP handler without listening, for tests.
func NewHandler(root *cobra.Command, token, home string) http.Handler {
	s, err := newServer(root, token, home)
	if err != nil {
		panic(err)
	}
	return s.routes()
}

// Serve starts the UI and blocks until ctx is done.
func Serve(ctx context.Context, root *cobra.Command, opts Options) error {
	if opts.Out == nil {
		opts.Out = os.Stdout
	}
	userHome, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	tok := make([]byte, 18)
	_, _ = rand.Read(tok)
	s, err := newServer(root, base64.RawURLEncoding.EncodeToString(tok), filepath.Join(userHome, ".immich-go-ui"))
	if err != nil {
		return err
	}

	ln, err := net.Listen("tcp", opts.Addr)
	if err != nil {
		return fmt.Errorf("can't listen on %s: %w (try another --ui-port)", opts.Addr, err)
	}
	host, port, _ := net.SplitHostPort(ln.Addr().String())
	if host == "0.0.0.0" || host == "::" {
		host = "localhost"
	}
	url := fmt.Sprintf("http://%s/", net.JoinHostPort(host, port))

	srv := &http.Server{Handler: s.routes(), ReadHeaderTimeout: 10 * time.Second}
	errc := make(chan error, 1)
	go func() { errc <- srv.Serve(ln) }()

	fmt.Fprintf(opts.Out, "\n  immich-go UI is running at %s\n  Run logs: %s\n  Press Ctrl+C to stop.\n\n", url, s.logDir)
	if !opts.NoBrowser {
		openBrowser(url)
	}

	select {
	case <-ctx.Done():
	case err := <-errc:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	}
	s.stopAll()
	shCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = srv.Shutdown(shCtx) //nolint:contextcheck // the parent context is already done
	return nil
}

func (s *server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/status", s.handleStatus)
	mux.HandleFunc("GET /api/schema", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, 200, s.schema) })
	mux.HandleFunc("POST /api/settings", func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, 400, "The UI is built into immich-go and always uses this executable.")
	})
	mux.HandleFunc("GET /api/fs", func(w http.ResponseWriter, r *http.Request) {
		res, err := listDir(r.URL.Query().Get("path"))
		if err != nil {
			writeError(w, 400, err.Error())
			return
		}
		writeJSON(w, 200, res)
	})
	mux.HandleFunc("GET /api/match", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		writeJSON(w, 200, matchFiles(q.Get("dir"), q.Get("pattern")))
	})
	mux.HandleFunc("POST /api/test-connection", func(w http.ResponseWriter, r *http.Request) {
		var body connRequest
		if !readJSON(w, r, &body) {
			return
		}
		writeJSON(w, 200, testConnection(r.Context(), body))
	})
	mux.HandleFunc("POST /api/runs", s.handleStartRun)
	mux.HandleFunc("GET /api/runs", s.handleListRuns)
	mux.HandleFunc("GET /api/runs/{id}/stream", s.handleStream)
	mux.HandleFunc("POST /api/runs/{id}/stop", func(w http.ResponseWriter, r *http.Request) {
		run := s.getRun(r.PathValue("id"))
		if run == nil {
			writeError(w, 404, "Run not found")
			return
		}
		writeJSON(w, 200, map[string]bool{"stopped": run.stop()})
	})
	mux.HandleFunc("GET /api/runs/{id}/log", s.handleLog)
	mux.HandleFunc("POST /api/reveal", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Target string `json:"target"`
		}
		if !readJSON(w, r, &body) {
			return
		}
		if _, err := os.Stat(body.Target); body.Target == "" || err != nil {
			writeError(w, 404, "Not found")
			return
		}
		reveal(body.Target)
		writeJSON(w, 200, map[string]bool{"ok": true})
	})

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !hostAllowed(r.Host) {
			writeError(w, 403, "Host not allowed")
			return
		}
		if !strings.HasPrefix(r.URL.Path, "/api/") {
			s.serveStatic(w, r)
			return
		}
		// Per-launch token: stops other web pages from driving this server.
		tok := r.Header.Get("X-IGUI-Token")
		if tok == "" {
			tok = r.URL.Query().Get("token")
		}
		if tok != s.token {
			writeError(w, 401, "Missing or bad token. Reload the page.")
			return
		}
		mux.ServeHTTP(w, r)
	})
}

// ---------- handlers ----------

func (s *server) handleStatus(w http.ResponseWriter, _ *http.Request) {
	var running *string
	s.mu.Lock()
	for _, id := range s.order {
		if s.runs[id].running() {
			running = ptr(id)
		}
	}
	s.mu.Unlock()
	userHome, _ := os.UserHomeDir()
	writeJSON(w, 200, map[string]any{
		"bin": map[string]any{
			"bin": s.bin, "path": s.bin, "found": true, "version": app.Version, "error": nil, "embedded": true,
		},
		"settings": map[string]any{},
		"platform": platform(),
		"home":     userHome,
		"logDir":   s.logDir,
		"running":  running,
	})
}

type startRequest struct {
	Mode   string         `json:"mode"`
	Source *string        `json:"source"`
	Values map[string]any `json:"values"`
	Args   []string       `json:"args"`
}

var reStamp = regexp.MustCompile(`[:.]`)

func (s *server) handleStartRun(w http.ResponseWriter, r *http.Request) {
	var body startRequest
	if !readJSON(w, r, &body) {
		return
	}
	src := s.schema.findSource(body.Mode, body.Source)
	if src == nil {
		writeError(w, 400, "Unknown mode or source")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, run := range s.runs {
		if run.running() {
			writeError(w, 409, "A run is already in progress")
			return
		}
	}

	// only known flags pass through
	st := FormState{Values: map[string]any{}, Args: body.Args}
	for _, f := range src.Flags {
		if v, ok := body.Values[f.Name]; ok {
			st.Values[f.Name] = v
		}
	}
	userLog := strings.TrimSpace(jsString(st.Values["log-file"]))
	delete(st.Values, "log-file")
	logFile := userLog
	if logFile == "" {
		stamp := reStamp.ReplaceAllString(time.Now().UTC().Format("2006-01-02T15:04:05"), "-")
		logFile = filepath.Join(s.logDir, stamp+"-"+strings.Join(src.Command, "-")+".json")
	}

	argv := BuildArgv(src, st, false)
	display := append([]string{"immich-go"}, BuildArgv(src, st, true)...)
	if slices.ContainsFunc(src.Flags, func(f *Flag) bool { return f.Name == "log-file" }) {
		n := len(src.Command)
		argv = slices.Insert(argv, n, "--log-file="+logFile)
		display = slices.Insert(display, n+1, "--log-file="+logFile)
	}

	m := RunMeta{Mode: body.Mode, Source: body.Source, Title: body.Mode, DryRun: truthy(st.Values["dry-run"]), Paths: []string{}}
	if body.Source != nil && *body.Source != "" {
		m.Title += " · " + *body.Source
	}
	for _, a := range st.Args {
		if strings.TrimSpace(a) != "" {
			m.Paths = append(m.Paths, strings.TrimSpace(a))
		}
	}
	if sv := jsString(st.Values["server"]); sv != "" {
		m.Server = &sv
	}

	run := newRun(s.bin, argv, display, logFile, userLog == "", m, s.home, s.remember)
	if err := run.start(); err != nil {
		writeError(w, 500, "Can't start immich-go: "+err.Error())
		return
	}
	s.runs[run.id] = run
	s.order = append(s.order, run.id)
	writeJSON(w, 200, map[string]string{"id": run.id})
}

func (s *server) handleListRuns(w http.ResponseWriter, _ *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := []Summary{}
	ids := map[string]bool{}
	for i := len(s.order) - 1; i >= 0; i-- {
		sum := s.runs[s.order[i]].Summary()
		sum.Progress = nil
		out = append(out, sum)
		ids[sum.ID] = true
	}
	for _, h := range s.history {
		if !ids[h.ID] {
			out = append(out, h)
		}
	}
	writeJSON(w, 200, out)
}

func (s *server) handleStream(w http.ResponseWriter, r *http.Request) {
	run := s.getRun(r.PathValue("id"))
	if run == nil {
		writeError(w, 404, "Run not found (immich-go may have restarted)")
		return
	}
	fl, ok := w.(http.Flusher)
	if !ok {
		writeError(w, 500, "Streaming not supported")
		return
	}
	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-cache")
	h.Set("X-Accel-Buffering", "no")
	w.WriteHeader(200)

	snap, ch := run.subscribe()
	sse(w, "snapshot", snap)
	fl.Flush()
	if ch == nil {
		return
	}
	defer run.unsubscribe(ch)
	for {
		select {
		case <-r.Context().Done():
			return
		case data, ok := <-ch:
			if !ok {
				return
			}
			sse(w, "batch", data)
			fl.Flush()
		}
	}
}

func (s *server) handleLog(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	file := ""
	if run := s.getRun(id); run != nil {
		file = run.Summary().LogFile
	} else {
		s.mu.Lock()
		for _, h := range s.history {
			if h.ID == id {
				file = h.LogFile
			}
		}
		s.mu.Unlock()
	}
	f, err := os.Open(file)
	if file == "" || err != nil {
		writeError(w, 404, "Log file not found")
		return
	}
	defer f.Close()
	w.Header().Set("Content-Type", "application/x-ndjson")
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", filepath.Base(file)))
	_, _ = io.Copy(w, f)
}

// ---------- runs & history ----------

func (s *server) getRun(id string) *Run {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.runs[id]
}

func (s *server) remember(run *Run) {
	sum := run.Summary()
	sum.Progress = nil
	s.mu.Lock()
	defer s.mu.Unlock()
	s.history = append([]Summary{sum}, s.history...)
	if len(s.history) > 50 {
		s.history = s.history[:50]
	}
	if b, err := json.MarshalIndent(s.history, "", "  "); err == nil {
		_ = os.WriteFile(s.histFile, b, 0o600)
	}
}

func (s *server) loadHistory() {
	b, err := os.ReadFile(s.histFile)
	if err != nil {
		return
	}
	_ = json.Unmarshal(b, &s.history)
}

func (s *server) stopAll() {
	s.mu.Lock()
	runs := make([]*Run, 0, len(s.runs))
	for _, r := range s.runs {
		runs = append(runs, r)
	}
	s.mu.Unlock()
	for _, r := range runs {
		if r.stop() {
			select {
			case <-r.done:
			case <-time.After(3 * time.Second):
			}
		}
	}
}

// ---------- static files ----------

func (s *server) serveStatic(w http.ResponseWriter, r *http.Request) {
	name := path.Clean(r.URL.Path)
	if name == "/" {
		name = "/index.html"
	}
	b, err := fs.ReadFile(webFS, "web"+name)
	if err != nil {
		writeError(w, 404, "Not found")
		return
	}
	ext := path.Ext(name)
	if ext == ".html" {
		b = []byte(strings.Replace(string(b), "__IGUI_TOKEN__", s.token, 1))
	}
	ct := mime.TypeByExtension(ext)
	if ct == "" {
		ct = "application/octet-stream"
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_, _ = w.Write(b)
}

// ---------- plumbing ----------

func hostAllowed(hostport string) bool {
	host := strings.ToLower(hostport)
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	host = strings.Trim(host, "[]")
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20))
	if err := dec.Decode(v); err != nil && !errors.Is(err, io.EOF) {
		writeError(w, 400, "Invalid JSON")
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	b, err := json.Marshal(v)
	if err != nil {
		status, b = http.StatusInternalServerError, []byte(`{"error":"Can't encode the response"}`)
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_, _ = w.Write(append(b, '\n'))
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func sse(w io.Writer, event string, data []byte) {
	_, _ = fmt.Fprintf(w, "event: %s\ndata: %s\n\n", event, data)
}

// platform returns the names the page expects (Node's process.platform).
func platform() string {
	if runtime.GOOS == "windows" {
		return "win32"
	}
	return runtime.GOOS
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}
