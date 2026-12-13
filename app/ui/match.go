package ui

import (
	"cmp"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// matchResult tells the page what a folder + file pattern picks up. immich-go
// expands wildcards with filepath.Glob (see fshelper.ParsePath), so the same
// call here shows exactly what a run will read.
type matchResult struct {
	Dir       string      `json:"dir"`
	Pattern   string      `json:"pattern"`
	Exists    bool        `json:"exists"`
	Whole     bool        `json:"whole"`
	Error     *string     `json:"error"`
	Message   string      `json:"message,omitempty"`
	Total     int         `json:"total"`
	Files     int         `json:"files"`
	Folders   int         `json:"folders"`
	Bytes     int64       `json:"bytes"`
	Items     []matchItem `json:"items"`
	Truncated bool        `json:"truncated"`
	Here      struct {
		Files   int `json:"files"`
		Folders int `json:"folders"`
		Zips    int `json:"zips"`
	} `json:"here"`
}

type matchItem struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Dir  bool   `json:"dir"`
	Size int64  `json:"size"`
}

const (
	maxMatchItems = 200
	maxMatchStat  = 2000
)

func matchFiles(dirIn, patternIn string) *matchResult {
	pattern := strings.TrimSpace(patternIn)
	out := &matchResult{Pattern: pattern, Whole: pattern == "", Items: []matchItem{}}
	if strings.TrimSpace(dirIn) == "" {
		return out
	}
	dir, err := filepath.Abs(strings.TrimSpace(dirIn))
	if err != nil {
		out.Error = ptr("not-found")
		return out
	}
	out.Dir = dir
	if st, err := os.Stat(dir); err != nil || !st.IsDir() {
		out.Error = ptr("not-found")
		return out
	}
	out.Exists = true

	// what is directly in the folder, for suggestions
	top, _ := os.ReadDir(dir)
	for _, e := range top {
		if isDirEntry(dir, e) {
			out.Here.Folders++
			continue
		}
		out.Here.Files++
		if strings.EqualFold(filepath.Ext(e.Name()), ".zip") {
			out.Here.Zips++
		}
	}

	var paths []string
	if out.Whole {
		for _, e := range top {
			paths = append(paths, filepath.Join(dir, e.Name()))
		}
	} else {
		paths, err = filepath.Glob(filepath.Join(dir, pattern))
		if err != nil {
			out.Error = ptr("bad-pattern")
			out.Message = `This pattern has a "[" without its closing "]".`
			return out
		}
	}
	out.Total = len(paths)
	items := make([]matchItem, 0, min(len(paths), maxMatchStat))
	for _, p := range paths[:min(len(paths), maxMatchStat)] {
		st, err := os.Stat(p)
		if err != nil {
			continue
		}
		name, err := filepath.Rel(dir, p)
		if err != nil {
			name = filepath.Base(p)
		}
		it := matchItem{Name: name, Path: p, Dir: st.IsDir()}
		if it.Dir {
			out.Folders++
		} else {
			it.Size = st.Size()
			out.Files++
			out.Bytes += it.Size
		}
		items = append(items, it)
	}
	slices.SortFunc(items, func(a, b matchItem) int {
		if a.Dir != b.Dir {
			if a.Dir {
				return -1
			}
			return 1
		}
		return cmp.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name))
	})
	out.Items = items[:min(len(items), maxMatchItems)]
	out.Truncated = len(paths) > len(out.Items)
	return out
}

func isDirEntry(dir string, e os.DirEntry) bool {
	if e.Type()&os.ModeSymlink != 0 {
		st, err := os.Stat(filepath.Join(dir, e.Name()))
		return err == nil && st.IsDir()
	}
	return e.IsDir()
}
