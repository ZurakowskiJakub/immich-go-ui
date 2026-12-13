package ui

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// A run is one immich-go child process. Its state is built from three
// streams: the JSON log file (one line per file event), the --no-ui progress
// line on stdout, and stderr. Updates go to SSE subscribers in batches.

const (
	maxEvents  = 20000
	maxConsole = 4000
	maxErrors  = 5000
	tick       = 250 * time.Millisecond
	maxBatch   = 1500
)

type RunMeta struct {
	Mode   string   `json:"mode"`
	Source *string  `json:"source"`
	Title  string   `json:"title"`
	DryRun bool     `json:"dryRun"`
	Paths  []string `json:"paths"`
	Server *string  `json:"server"`
}

type Milestone struct {
	ID    string `json:"id"`
	T     int64  `json:"t"`
	Label string `json:"label"`
}

type Event struct {
	Seq   int64          `json:"seq"`
	T     int64          `json:"t"`
	Key   string         `json:"key"`
	Cat   string         `json:"cat"`
	Level string         `json:"level"`
	File  any            `json:"file"`
	Attrs map[string]any `json:"attrs"`
}

type RunError struct {
	Seq    int64  `json:"seq"`
	T      int64  `json:"t"`
	Msg    string `json:"msg"`
	File   any    `json:"file,omitempty"`
	Detail string `json:"detail"`
}

type ConsoleLine struct {
	Seq    int64  `json:"seq"`
	T      int64  `json:"t"`
	Stream string `json:"stream"`
	Text   string `json:"text"`
}

type Notice struct {
	Seq   int64          `json:"seq"`
	T     int64          `json:"t"`
	Level string         `json:"level"`
	Msg   string         `json:"msg"`
	Attrs map[string]any `json:"attrs"`
}

type FlagValue struct {
	Name   string `json:"name"`
	Value  any    `json:"value"`
	Origin string `json:"origin"`
}

type Progress struct {
	ImmichRead   int   `json:"immichRead"`
	Found        int   `json:"found"`
	UploadErrors int   `json:"uploadErrors"`
	Uploaded     int   `json:"uploaded"`
	T            int64 `json:"t"`
}

// Summary is the part of a run's state sent with every update and kept in history.
type Summary struct {
	ID         string         `json:"id"`
	Status     string         `json:"status"`
	Phase      string         `json:"phase"`
	StartedAt  int64          `json:"startedAt"`
	EndedAt    *int64         `json:"endedAt"`
	ExitCode   *int           `json:"exitCode"`
	PID        int            `json:"pid"`
	Command    []string       `json:"command"`
	Meta       RunMeta        `json:"meta"`
	LogFile    string         `json:"logFile"`
	Counts     map[string]int `json:"counts"`
	Cat        map[string]int `json:"cat"`
	Progress   *Progress      `json:"progress,omitempty"`
	Milestones []Milestone    `json:"milestones"`
	ServerInfo map[string]any `json:"serverInfo"`
	ErrorCount int            `json:"errorCount"`
	Now        int64          `json:"now"`
	Report     *string        `json:"report"`
}

type snapshotMsg struct {
	Summary
	Events  []Event       `json:"events"`
	Errors  []RunError    `json:"errors"`
	Console []ConsoleLine `json:"console"`
	Notices []Notice      `json:"notices"`
	Flags   []FlagValue   `json:"flags"`
}

type batchMsg struct {
	Summary
	Events        []Event       `json:"events"`
	DroppedEvents int           `json:"droppedEvents"`
	Console       []ConsoleLine `json:"console"`
	Errors        []RunError    `json:"errors"`
	Notices       []Notice      `json:"notices"`
	Flags         []FlagValue   `json:"flags,omitempty"`
}

type Run struct {
	mu sync.Mutex

	id      string
	bin     string
	argv    []string
	display []string
	logFile string
	ownsLog bool
	meta    RunMeta
	cwd     string
	onEnd   func(*Run)

	cmd           *exec.Cmd
	status        string
	phase         string
	startedAt     int64
	endedAt       *int64
	exitCode      *int
	stopRequested bool
	milestones    []Milestone

	counts     map[string]int
	cat        map[string]int
	events     []Event
	errors     []RunError
	console    []ConsoleLine
	flags      []FlagValue
	notices    []Notice
	serverInfo map[string]any
	progress   *Progress
	report     *string

	seq         int64
	pending     batchMsg
	flagsDirty  bool
	dirty       bool
	subscribers map[chan []byte]struct{}

	logOffset  int64
	logRest    string
	stdoutRest string
	inFlags    bool
	inReport   bool
	done       chan struct{}
}

func newRun(bin string, argv, display []string, logFile string, ownsLog bool, meta RunMeta, cwd string, onEnd func(*Run)) *Run {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	now := nowMs()
	return &Run{
		id: hex.EncodeToString(b), bin: bin, argv: argv, display: display, logFile: logFile, ownsLog: ownsLog,
		meta: meta, cwd: cwd, onEnd: onEnd,
		status: "running", phase: "starting", startedAt: now,
		milestones:  []Milestone{{"starting", now, "Process started"}},
		counts:      map[string]int{},
		cat:         map[string]int{"discovered": 0, "processed": 0, "skipped": 0, "discarded": 0, "error": 0, "side": 0, "info": 0},
		serverInfo:  map[string]any{},
		subscribers: map[chan []byte]struct{}{},
		done:        make(chan struct{}),
	}
}

func (r *Run) start() error {
	_ = os.MkdirAll(filepath.Dir(r.logFile), 0o700)
	if r.ownsLog {
		_ = os.WriteFile(r.logFile, nil, 0o600)
	}
	cmd := exec.Command(r.bin, r.argv...) //nolint:gosec // runs this same executable with arguments built from its own flag schema
	cmd.Dir = r.cwd
	cmd.Env = append(os.Environ(), "NO_COLOR=1", "TERM=dumb")
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return err
	}
	r.cmd = cmd

	var wg sync.WaitGroup
	wg.Add(2)
	go func() { defer wg.Done(); pump(stdout, r.onStdout) }()
	go func() {
		defer wg.Done()
		pump(stderr, func(s string) { r.mu.Lock(); r.pushConsole("stderr", s); r.mu.Unlock() })
	}()

	go func() {
		t := time.NewTicker(tick)
		defer t.Stop()
		for {
			select {
			case <-r.done:
				return
			case <-t.C:
				r.mu.Lock()
				r.readLog()
				r.flush(false)
				r.mu.Unlock()
			}
		}
	}()

	go func() {
		wg.Wait()
		err := cmd.Wait()
		code := 0
		if err != nil {
			code = -1
			var ee *exec.ExitError
			if errors.As(err, &ee) {
				code = ee.ExitCode()
			}
		}
		time.Sleep(300 * time.Millisecond) // let the log flush
		r.mu.Lock()
		r.readLog()
		r.finish(code)
		r.mu.Unlock()
		if r.onEnd != nil {
			r.onEnd(r)
		}
	}()
	return nil
}

func pump(rd io.Reader, fn func(string)) {
	buf := make([]byte, 32*1024)
	for {
		n, err := rd.Read(buf)
		if n > 0 {
			fn(string(buf[:n]))
		}
		if err != nil {
			return
		}
	}
}

func (r *Run) stop() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.status != "running" || r.cmd == nil || r.cmd.Process == nil {
		return false
	}
	r.stopRequested = true
	r.mark("stopping", "Stop requested")
	if runtime.GOOS == "windows" {
		_ = r.cmd.Process.Kill()
		return true
	}
	_ = r.cmd.Process.Signal(os.Interrupt)
	p := r.cmd.Process
	go func() {
		select {
		case <-r.done:
		case <-time.After(8 * time.Second):
			_ = p.Kill()
		}
	}()
	return true
}

// finish is called with r.mu held.
func (r *Run) finish(code int) {
	if r.status != "running" {
		return
	}
	r.exitCode = &code
	now := nowMs()
	r.endedAt = &now
	if r.stdoutRest != "" {
		r.consoleLine("stdout", r.stdoutRest)
		r.stdoutRest = ""
	}
	// immich-go exits 1 when some files failed even though the run completed:
	// that is "finished with errors", not a crash.
	switch {
	case r.stopRequested:
		r.status = "stopped"
	case code == 0:
		r.status = "done"
	case r.report != nil && r.cat["error"] > 0:
		r.status = "partial"
	default:
		r.status = "failed"
	}
	r.phase = r.status
	var label string
	switch r.status {
	case "done":
		label = "Finished"
	case "partial":
		label = fmt.Sprintf("Finished with %d error(s)", r.cat["error"])
	case "stopped":
		label = "Stopped by you"
	default:
		label = fmt.Sprintf("Exited with code %d", code)
	}
	r.mark(r.status, label)
	r.flush(true)
	for ch := range r.subscribers {
		close(ch)
	}
	r.subscribers = map[chan []byte]struct{}{}
	close(r.done)
}

func (r *Run) mark(id, label string) {
	for _, m := range r.milestones {
		if m.ID == id {
			return
		}
	}
	r.milestones = append(r.milestones, Milestone{id, nowMs(), label})
	if id != "stopping" {
		r.phase = id
	}
	r.dirty = true
}

// ---------- stdout / console ----------

var reProgress = regexp.MustCompile(`Immich read (\d+)%, Assets found: (\d+), Upload errors: (\d+), Uploaded (\d+)`)

func (r *Run) onStdout(text string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	// --no-ui writes "\rImmich read 100%, Assets found: 3, Upload errors: 0, Uploaded 2 ."
	s := r.stdoutRest + text
	for {
		i := strings.IndexAny(s, "\r\n")
		if i < 0 {
			break
		}
		r.consoleLine("stdout", s[:i])
		s = s[i+1:]
	}
	r.stdoutRest = s
	if strings.Contains(s, "Immich read") {
		r.parseProgress(s)
	}
}

func (r *Run) consoleLine(stream, line string) {
	if r.parseProgress(line) {
		return
	}
	if strings.TrimSpace(line) == "" && stream == "stdout" {
		return
	}
	r.pushConsole(stream, line)
}

func (r *Run) parseProgress(line string) bool {
	m := reProgress.FindStringSubmatch(line)
	if m == nil {
		return false
	}
	p := &Progress{ImmichRead: atoi(m[1]), Found: atoi(m[2]), UploadErrors: atoi(m[3]), Uploaded: atoi(m[4]), T: nowMs()}
	r.progress = p
	if p.ImmichRead < 100 {
		r.mark("indexing", "Reading what is already on the server")
	}
	r.dirty = true
	return true
}

func (r *Run) pushConsole(stream, text string) {
	for _, line := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		if line == "" {
			continue
		}
		r.seq++
		c := ConsoleLine{r.seq, nowMs(), stream, line}
		r.console = append(r.console, c)
		r.pending.Console = append(r.pending.Console, c)
	}
	if len(r.console) > maxConsole {
		r.console = slices.Clone(r.console[len(r.console)-maxConsole:])
	}
	r.dirty = true
}

// ---------- log tail ----------

func (r *Run) readLog() {
	f, err := os.Open(r.logFile)
	if err != nil {
		return
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil {
		return
	}
	if st.Size() < r.logOffset {
		r.logOffset = 0 // truncated
	}
	if st.Size() == r.logOffset {
		return
	}
	buf := make([]byte, min(st.Size()-r.logOffset, 8<<20))
	got, err := f.ReadAt(buf, r.logOffset)
	if err != nil && !errors.Is(err, io.EOF) {
		r.pushConsole("ui", "log read error: "+err.Error())
		return
	}
	r.logOffset += int64(got)
	lines := strings.Split(r.logRest+string(buf[:got]), "\n")
	r.logRest = lines[len(lines)-1]
	for _, l := range lines[:len(lines)-1] {
		r.onLogLine(strings.TrimSpace(l))
	}
}

var (
	reConnectedUser = regexp.MustCompile(`^Connected, user:\s*`)
	reUserID        = regexp.MustCompile(`, ID:.*$`)
	reAssetsOnSrv   = regexp.MustCompile(`^Assets on the server: (\d+)`)
	reNotice        = regexp.MustCompile(`(?i)created album|updated album|created tag|updated tag|Immich Job command sent|Stacking|Asset .* deleted`)
)

func (r *Run) onLogLine(line string) {
	if line == "" {
		return
	}
	var attrs map[string]any
	if err := json.Unmarshal([]byte(line), &attrs); err != nil {
		r.pushConsole("log", line)
		return
	}
	msg, _ := attrs["msg"].(string)
	level, _ := attrs["level"].(string)
	t := nowMs()
	if ts, ok := attrs["time"].(string); ok {
		if pt, err := time.Parse(time.RFC3339Nano, ts); err == nil {
			t = pt.UnixMilli()
		}
	}
	delete(attrs, "msg")
	delete(attrs, "level")
	delete(attrs, "time")
	r.dirty = true

	// header: "Flags:" then one line per flag with {"--name": value, origin}
	switch {
	case msg == "Flags:":
		r.inFlags = true
		return
	case msg == "Arguments:":
		r.inFlags = false
		return
	case r.inFlags && msg == "":
		for k, v := range attrs {
			if strings.HasPrefix(k, "--") {
				origin, _ := attrs["origin"].(string)
				r.flags = append(r.flags, FlagValue{strings.TrimPrefix(k, "--"), v, origin})
				r.flagsDirty = true
				return
			}
		}
	}

	if ev, ok := eventsByMsg[msg]; ok {
		r.counts[ev.Key]++
		r.cat[ev.Cat]++
		if ev.Cat == "discovered" && r.phase != "uploading" {
			r.mark("scanning", "Scanning source files")
		}
		if ev.Cat == "processed" || ev.Cat == "skipped" {
			if r.meta.Mode == "archive" {
				r.mark("uploading", "Writing archive")
			} else {
				r.mark("uploading", "Processing assets")
			}
		}
		file := attrs["file"]
		delete(attrs, "file")
		r.seq++
		e := Event{r.seq, t, ev.Key, ev.Cat, level, file, attrs}
		r.events = append(r.events, e)
		r.pending.Events = append(r.pending.Events, e)
		if len(r.events) > maxEvents {
			r.events = slices.Clone(r.events[len(r.events)-maxEvents:])
		}
		if ev.Cat == "error" {
			r.addError(RunError{T: t, Msg: msg, File: file, Detail: firstNonEmpty(str(attrs["error"]), str(attrs["err"]), str(attrs["reason"]))})
		}
		return
	}

	// the final report block is kept verbatim
	if msg == "Asset Tracking Report:" {
		r.inReport = true
		r.mark("report", "Report written")
	}
	if r.inReport && len(attrs) == 0 {
		rep := msg + "\n"
		if r.report != nil {
			rep = *r.report + rep
		}
		r.report = &rep
		return
	}

	switch {
	case reConnectedUser.MatchString(msg):
		r.serverInfo["user"] = reUserID.ReplaceAllString(reConnectedUser.ReplaceAllString(msg, ""), "")
	case reAssetsOnSrv.MatchString(msg):
		r.serverInfo["existingAssets"] = atoi(reAssetsOnSrv.FindStringSubmatch(msg)[1])
	}
	switch {
	case strings.HasPrefix(msg, "Connection to the server"):
		r.mark("connecting", strings.TrimSpace(msg))
	case strings.HasPrefix(msg, "Server status: OK"):
		r.mark("connected", "Server reachable & key accepted")
	case msg == "Server information:":
		for k, v := range attrs {
			r.serverInfo[k] = v
		}
	case msg == "Running environment:":
		r.serverInfo["env"] = attrs
	case strings.Contains(msg, "Dry-run mode enabled"):
		r.mark("dryrun", "Dry run: nothing will be changed")
	case msg == "in ArchiveCmd.Run":
		r.mark("archive", "Archive started")
	}

	if reNotice.MatchString(msg) {
		r.seq++
		n := Notice{r.seq, t, level, msg, attrs}
		r.notices = append(r.notices, n)
		r.pending.Notices = append(r.pending.Notices, n)
		if len(r.notices) > 2000 {
			r.notices = r.notices[1:]
		}
		if strings.Contains(msg, "Immich Job command sent") && r.phase == "uploading" {
			r.mark("finishing", "Finishing up (albums, tags, jobs)")
		}
	}
	if level == "ERROR" {
		detail := firstNonEmpty(str(attrs["err"]), str(attrs["error"]))
		if detail == "" && len(attrs) > 0 {
			detail = fmtAttrs(attrs)
		}
		// immich-go logs a generic line ("Error", or the bare error text) after a
		// file's "server error": count it once. "context canceled" comes from
		// workers shutting down after a stop, not from a file.
		dup := msg == "context canceled"
		same := strings.TrimSpace(firstNonEmpty(detail, msg))
		for _, e := range r.errors[max(0, len(r.errors)-200):] {
			if dup {
				break
			}
			dup = e.File != nil && strings.TrimSpace(e.Detail) == same
		}
		if !dup {
			r.addError(RunError{T: t, Msg: msg, Detail: detail})
		}
	}
	if level == "WARN" || level == "ERROR" || (level == "INFO" && msg != "") {
		line := fmt.Sprintf("%-5s %s", level, msg)
		if len(attrs) > 0 {
			line += " " + fmtAttrs(attrs)
		}
		r.pushConsole("log", line)
	}
}

func (r *Run) addError(e RunError) {
	r.seq++
	e.Seq = r.seq
	r.errors = append(r.errors, e)
	r.pending.Errors = append(r.pending.Errors, e)
	if len(r.errors) > maxErrors {
		r.errors = r.errors[1:]
	}
}

// ---------- state & streaming ----------

// summary is called with r.mu held.
func (r *Run) summary() Summary {
	pid := 0
	if r.cmd != nil && r.cmd.Process != nil {
		pid = r.cmd.Process.Pid
	}
	return Summary{
		ID: r.id, Status: r.status, Phase: r.phase, StartedAt: r.startedAt, EndedAt: r.endedAt,
		ExitCode: r.exitCode, PID: pid, Command: r.display, Meta: r.meta, LogFile: r.logFile,
		Counts: cloneMap(r.counts), Cat: cloneMap(r.cat), Progress: r.progress, Milestones: slices.Clone(r.milestones),
		ServerInfo: cloneMap(r.serverInfo), ErrorCount: len(r.errors), Now: nowMs(), Report: r.report,
	}
}

// Summary returns the run's current summary.
func (r *Run) Summary() Summary {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.summary()
}

func (r *Run) running() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.status == "running"
}

// subscribe returns the current snapshot and, while the run is going, a
// channel of later batches (closed when the run ends).
func (r *Run) subscribe() ([]byte, chan []byte) {
	r.mu.Lock()
	defer r.mu.Unlock()
	snap, err := json.Marshal(snapshotMsg{
		Summary: r.summary(),
		Events:  tail(r.events, 3000), Errors: tail(r.errors, 1000), Console: tail(r.console, 2000),
		Notices: tail(r.notices, 500), Flags: nonNil(slices.Clone(r.flags)),
	})
	if err != nil {
		// log attributes are decoded JSON, so this should not happen; send the summary alone
		snap, _ = json.Marshal(r.summary()) //nolint:errchkjson // plain structs and maps
	}
	if r.status != "running" {
		return snap, nil
	}
	ch := make(chan []byte, 64)
	r.subscribers[ch] = struct{}{}
	return snap, ch
}

func (r *Run) unsubscribe(ch chan []byte) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.subscribers[ch]; ok {
		delete(r.subscribers, ch)
		close(ch)
	}
}

// flush is called with r.mu held.
func (r *Run) flush(force bool) {
	if !r.dirty && !force {
		return
	}
	r.dirty = false
	p := r.pending
	r.pending = batchMsg{}
	b := batchMsg{
		Summary: r.summary(),
		Events:  tail(p.Events, maxBatch), DroppedEvents: max(0, len(p.Events)-maxBatch),
		Console: tail(p.Console, 500), Errors: nonNil(p.Errors), Notices: nonNil(p.Notices),
	}
	if r.flagsDirty {
		b.Flags = slices.Clone(r.flags)
		r.flagsDirty = false
	}
	data, err := json.Marshal(b)
	if err != nil {
		return
	}
	for ch := range r.subscribers {
		select {
		case ch <- data:
		default: // slow client: drop this batch, the counts in the next one stay exact
		}
	}
}

// ---------- helpers ----------

func nowMs() int64 { return time.Now().UnixMilli() }

func atoi(s string) int {
	n, _ := strconv.Atoi(s)
	return n
}

func str(v any) string {
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	b, err := json.Marshal(v)
	if err != nil {
		return fmt.Sprint(v)
	}
	return string(b)
}

func fmtAttrs(a map[string]any) string {
	keys := make([]string, 0, len(a))
	for k := range a {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, k+"="+str(a[k]))
	}
	return strings.Join(parts, " ")
}

func tail[T any](s []T, n int) []T {
	if len(s) > n {
		s = s[len(s)-n:]
	}
	return nonNil(slices.Clone(s))
}

func nonNil[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}

func cloneMap[K comparable, V any](m map[K]V) map[K]V {
	out := make(map[K]V, len(m))
	for k, v := range m {
		out[k] = v
	}
	return out
}
