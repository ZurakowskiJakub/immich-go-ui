package ui

import (
	"cmp"
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"time"
)

// ---------- folder picker ----------

type dirEntry struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Dir  bool   `json:"dir"`
	Size int64  `json:"size,omitempty"`
}

type dirListing struct {
	Path    string     `json:"path"`
	Parent  *string    `json:"parent"`
	Entries []dirEntry `json:"entries"`
	Roots   bool       `json:"roots,omitempty"`
	Home    string     `json:"home"`
	Sep     string     `json:"sep"`
}

// listDir lists a folder for the picker. An empty path lists the drives on
// Windows and / elsewhere.
func listDir(p string) (*dirListing, error) {
	home, _ := os.UserHomeDir()
	if p == "" {
		if runtime.GOOS == "windows" {
			out := &dirListing{Entries: []dirEntry{}, Roots: true, Home: home, Sep: string(filepath.Separator)}
			for l := 'A'; l <= 'Z'; l++ {
				d := string(l) + `:\`
				if _, err := os.Stat(d); err == nil {
					out.Entries = append(out.Entries, dirEntry{Name: d, Path: d, Dir: true})
				}
			}
			return out, nil
		}
		p = "/"
	}
	abs, err := filepath.Abs(p)
	if err != nil {
		return nil, err
	}
	des, err := os.ReadDir(abs)
	if err != nil {
		return nil, err
	}
	entries := make([]dirEntry, 0, len(des))
	for _, d := range des {
		if strings.HasPrefix(d.Name(), "$") || d.Name() == "System Volume Information" {
			continue
		}
		full := filepath.Join(abs, d.Name())
		info, err := os.Stat(full) // follows links
		if err != nil {
			continue
		}
		e := dirEntry{Name: d.Name(), Path: full, Dir: info.IsDir()}
		if !e.Dir {
			e.Size = info.Size()
		}
		entries = append(entries, e)
	}
	slices.SortFunc(entries, func(a, b dirEntry) int {
		if a.Dir != b.Dir {
			if a.Dir {
				return -1
			}
			return 1
		}
		return cmp.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name))
	})
	out := &dirListing{Path: abs, Entries: entries, Home: home, Sep: string(filepath.Separator)}
	if parent := filepath.Dir(abs); parent != abs {
		out.Parent = &parent
	} else if runtime.GOOS == "windows" {
		out.Parent = ptr("") // back to the drive list
	}
	return out, nil
}

// ---------- connection test ----------

type connRequest struct {
	Server     string `json:"server"`
	APIKey     string `json:"apiKey"`
	SkipVerify bool   `json:"skipVerify"`
}

type connStep struct {
	OK     bool   `json:"ok"`
	Label  string `json:"label"`
	Detail string `json:"detail"`
}

type connResult struct {
	OK      bool           `json:"ok"`
	Steps   []connStep     `json:"steps"`
	Version string         `json:"version,omitempty"`
	User    map[string]any `json:"user,omitempty"`
	Stats   map[string]any `json:"stats,omitempty"`
}

// testConnection checks the server and API key before a run, the way the page
// shows it: reach the server, read its version, sign in, read the library size.
func testConnection(ctx context.Context, req connRequest) connResult {
	out := connResult{Steps: []connStep{}}
	if strings.TrimSpace(req.Server) == "" {
		out.Steps = append(out.Steps, connStep{false, "Server address", "Enter the server address first"})
		return out
	}
	client := &http.Client{Timeout: 8 * time.Second}
	if req.SkipVerify {
		client.Transport = &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}} //nolint:gosec // the user asked to accept self-signed certificates
	}
	get := func(p, key string) (int, map[string]any, string, error) {
		r, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(req.Server, "/")+"/api"+p, http.NoBody)
		if err != nil {
			return 0, nil, "", fmt.Errorf("invalid server address")
		}
		r.Header.Set("Accept", "application/json")
		if key != "" {
			r.Header.Set("x-api-key", key)
		}
		resp, err := client.Do(r)
		if err != nil {
			return 0, nil, "", err
		}
		defer resp.Body.Close()
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		var j map[string]any
		_ = json.Unmarshal(b, &j)
		return resp.StatusCode, j, string(b[:min(len(b), 300)]), nil
	}

	st, j, text, err := get("/server/ping", "")
	if err != nil {
		out.Steps = append(out.Steps, connStep{false, "Reach server", err.Error()})
		return out
	}
	pong := j != nil && j["res"] == "pong"
	detail := "pong"
	if !pong {
		detail = fmt.Sprintf("HTTP %d: %s", st, text)
	}
	out.Steps = append(out.Steps, connStep{pong, "Reach server", detail})
	if !pong {
		return out
	}
	if st, j, _, err := get("/server/about", req.APIKey); err == nil && st == 200 && j != nil {
		out.Version = str(j["version"])
		out.Steps = append(out.Steps, connStep{true, "Server version", out.Version})
	}
	if req.APIKey == "" {
		out.Steps = append(out.Steps, connStep{false, "API key", "No API key entered"})
		return out
	}
	st, j, text, err = get("/users/me", req.APIKey)
	okUser := err == nil && st == 200 && j != nil
	switch {
	case okUser:
		name := firstNonEmpty(str(j["name"]), str(j["email"]))
		if j["isAdmin"] == true {
			name += " (admin)"
		}
		out.Steps = append(out.Steps, connStep{true, "API key", "Signed in as " + name})
		out.User = map[string]any{"name": j["name"], "email": j["email"], "isAdmin": j["isAdmin"]}
		if st, j, _, err := get("/assets/statistics", req.APIKey); err == nil && st == 200 && j != nil {
			out.Stats = j
			out.Steps = append(out.Steps, connStep{true, "Library", fmt.Sprintf("%v photos, %v videos", j["images"], j["videos"])})
		}
	case err != nil:
		out.Steps = append(out.Steps, connStep{false, "API key", err.Error()})
	default:
		msg := text
		if j != nil && j["message"] != nil {
			msg = str(j["message"])
		}
		out.Steps = append(out.Steps, connStep{false, "API key", fmt.Sprintf("HTTP %d: %s", st, msg)})
	}
	out.OK = okUser
	return out
}
