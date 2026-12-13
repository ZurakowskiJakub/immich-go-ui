package ui

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func matchFixture(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	for _, f := range []string{"takeout-001.zip", "takeout-002.zip", "Takeout-old.zip", "google-photos.zip", "notes.txt"} {
		if err := os.WriteFile(filepath.Join(dir, f), []byte("x"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Mkdir(filepath.Join(dir, "Takeout extracted"), 0o700); err != nil {
		t.Fatal(err)
	}
	return dir
}

func names(m *matchResult) []string {
	out := make([]string, 0, len(m.Items))
	for _, it := range m.Items {
		out = append(out, it.Name)
	}
	return out
}

func TestMatchPattern(t *testing.T) {
	m := matchFiles(matchFixture(t), "takeout-*.zip")
	if m.Error != nil {
		t.Fatalf("error %s", *m.Error)
	}
	// filepath.Glob is case-sensitive, as in immich-go: Takeout-old.zip is left out
	if got := names(m); !slices.Equal(got, []string{"takeout-001.zip", "takeout-002.zip"}) {
		t.Errorf("matches = %v", got)
	}
	if m.Files != 2 || m.Here.Zips != 4 || m.Here.Folders != 1 {
		t.Errorf("counts: files %d, zips here %d, folders here %d", m.Files, m.Here.Zips, m.Here.Folders)
	}
}

func TestMatchFoldersAndWhole(t *testing.T) {
	dir := matchFixture(t)
	m := matchFiles(dir, "Take*")
	if got := names(m); !slices.Equal(got, []string{"Takeout extracted", "Takeout-old.zip"}) || m.Folders != 1 {
		t.Errorf("Take* = %v (folders %d)", got, m.Folders)
	}
	if w := matchFiles(dir, ""); !w.Whole || w.Total != 6 {
		t.Errorf("whole folder: whole=%v total=%d", w.Whole, w.Total)
	}
}

func TestMatchErrors(t *testing.T) {
	if m := matchFiles(filepath.Join(t.TempDir(), "missing"), "*"); m.Error == nil || *m.Error != "not-found" {
		t.Errorf("missing folder: %+v", m.Error)
	}
	if m := matchFiles(matchFixture(t), "take[out*.zip"); m.Error == nil || *m.Error != "bad-pattern" {
		t.Errorf("bad pattern: %+v", m.Error)
	}
}
