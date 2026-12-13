package ui_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/simulot/immich-go/app/root"
	"github.com/simulot/immich-go/app/ui"
)

func schema(t *testing.T) *ui.Schema {
	t.Helper()
	c, _ := root.RootImmichGoCommand(context.Background())
	return ui.BuildSchema(c)
}

func source(t *testing.T, s *ui.Schema, mode, id string) *ui.Source {
	t.Helper()
	for _, m := range s.Modes {
		if m.ID != mode {
			continue
		}
		for _, src := range m.Sources {
			if (src.ID == nil && id == "") || (src.ID != nil && *src.ID == id) {
				return src
			}
		}
	}
	t.Fatalf("source %s %s not found", mode, id)
	return nil
}

func flag(t *testing.T, src *ui.Source, name string) *ui.Flag {
	t.Helper()
	for _, f := range src.Flags {
		if f.Name == name {
			return f
		}
	}
	t.Fatalf("flag --%s not found in %v", name, src.Command)
	return nil
}

func TestSchemaFromCommandTree(t *testing.T) {
	s := schema(t)
	modes := make([]string, 0, len(s.Modes))
	for _, m := range s.Modes {
		modes = append(modes, m.ID)
	}
	if !slices.Equal(modes[:3], []string{"upload", "archive", "stack"}) {
		t.Fatalf("modes = %v, want upload, archive, stack first", modes)
	}

	folder := source(t, s, "upload", "from-folder")
	if !slices.Equal(folder.Command, []string{"upload", "from-folder"}) {
		t.Errorf("command = %v", folder.Command)
	}
	if folder.Positional == nil || !folder.Positional.Multiple {
		t.Errorf("positional = %+v, want multiple paths", folder.Positional)
	}
	if f := flag(t, folder, "api-key"); f.Widget != "secret" || !f.Secret || f.Group != "connection" {
		t.Errorf("api-key = %+v", f)
	}
	if f := flag(t, folder, "folder-as-album"); f.Widget != "select" || !slices.Contains(f.Choices, "FOLDER") {
		t.Errorf("folder-as-album = %+v", f)
	}
	if f := flag(t, folder, "date-range"); f.Widget != "daterange" {
		t.Errorf("date-range widget = %s", f.Widget)
	}
	if f := flag(t, folder, "no-ui"); !f.Managed || f.ManagedValue != true {
		t.Errorf("no-ui should be managed: %+v", f)
	}
	if f := flag(t, folder, "log-type"); !f.Managed || f.ManagedValue != "JSON" {
		t.Errorf("log-type should be managed: %+v", f)
	}
	if f := flag(t, folder, "dry-run"); f.Widget != "bool" || f.Default != false || f.Scope != "global" {
		t.Errorf("dry-run = %+v", f)
	}
	if f := flag(t, folder, "ban-file"); len(f.Builtin) == 0 {
		t.Errorf("ban-file should list built-in patterns: %+v", f)
	}
	for _, f := range folder.Flags {
		if f.Name == "ui" || f.Name == "help" {
			t.Errorf("--%s must not be offered to runs", f.Name)
		}
	}

	stack := source(t, s, "stack", "")
	if stack.ID != nil || !slices.Equal(stack.Command, []string{"stack"}) {
		t.Errorf("stack source = %+v", stack)
	}
	arch := source(t, s, "archive", "from-folder")
	flag(t, arch, "write-to-folder")
}

func TestBuildArgv(t *testing.T) {
	src := source(t, schema(t), "upload", "from-folder")
	st := ui.FormState{
		Values: map[string]any{
			"server":          "http://localhost:2283",
			"api-key":         "abcdefghijkl",
			"folder-as-album": "FOLDER",
			"tag":             []any{"trips/2026", " ", "family"},
			"dry-run":         true,
			"recursive":       true, // default: left out
			"into-album":      "",   // empty: left out
			"unknown":         "x",  // not a flag: left out
		},
		Args: []string{"D:\\Photos", "  "},
	}
	got := ui.BuildArgv(src, st, false)
	want := []string{
		"upload", "from-folder",
		"--server=http://localhost:2283", "--api-key=abcdefghijkl",
		"--folder-as-album=FOLDER", "--tag=trips/2026", "--tag=family",
		"--dry-run", "--no-ui", "--log-type=JSON",
		"D:\\Photos",
	}
	for _, w := range want {
		if !slices.Contains(got, w) {
			t.Errorf("argv %v is missing %q", got, w)
		}
	}
	for _, a := range got {
		if a == "--recursive" || a == "--into-album=" || a == "--unknown=x" || a == "  " {
			t.Errorf("argv should not contain %q", a)
		}
	}
	if got[len(got)-1] != "D:\\Photos" {
		t.Errorf("paths must come last: %v", got)
	}
	masked := ui.BuildArgv(src, st, true)
	if !slices.Contains(masked, "--api-key=abc••••••kl") {
		t.Errorf("api key not masked: %v", masked)
	}
}

func TestAPIRequiresTokenAndLocalHost(t *testing.T) {
	c, _ := root.RootImmichGoCommand(context.Background())
	h := ui.NewHandler(c, "secret-token", t.TempDir())

	do := func(host, path, token string) int {
		r := httptest.NewRequest(http.MethodGet, path, http.NoBody)
		r.Host = host
		if token != "" {
			r.Header.Set("X-IGUI-Token", token)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	if code := do("127.0.0.1:4783", "/api/schema", ""); code != http.StatusUnauthorized {
		t.Errorf("no token: got %d, want 401", code)
	}
	if code := do("evil.example:4783", "/api/schema", "secret-token"); code != http.StatusForbidden {
		t.Errorf("foreign host: got %d, want 403", code)
	}
	if code := do("localhost:4783", "/api/schema", "secret-token"); code != http.StatusOK {
		t.Errorf("good request: got %d, want 200", code)
	}
	if code := do("127.0.0.1:4783", "/", ""); code != http.StatusOK {
		t.Errorf("index page: got %d, want 200", code)
	}
}
