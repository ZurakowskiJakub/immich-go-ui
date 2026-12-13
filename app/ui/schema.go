package ui

import (
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/simulot/immich-go/app"
	"github.com/spf13/cobra"
	"github.com/spf13/pflag"
)

// The schema describes every command, source and flag to the browser. It is
// read from the cobra command tree at run time: nothing about the flags is
// hard-coded, so new flags show up in the UI on their own. The tables below
// only add presentation hints (groups, widgets, choices) for flags we know.

type Schema struct {
	Version string  `json:"version"`
	Groups  []Group `json:"groups"`
	Modes   []*Mode `json:"modes"`
}

type Group struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Icon  string `json:"icon"`
}

type Mode struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Blurb       string    `json:"blurb"`
	Icon        string    `json:"icon"`
	Description string    `json:"description"`
	Sources     []*Source `json:"sources"`
}

type Source struct {
	ID          *string     `json:"id"` // nil for a command without sources (stack)
	Title       string      `json:"title"`
	Blurb       string      `json:"blurb"`
	Icon        string      `json:"icon"`
	Description string      `json:"description"`
	Command     []string    `json:"command"`
	Positional  *Positional `json:"positional"`
	Flags       []*Flag     `json:"flags"`
}

type Positional struct {
	Label    string `json:"label"`
	Multiple bool   `json:"multiple"`
	Accepts  string `json:"accepts"`
}

type Flag struct {
	Name          string   `json:"name"`
	Short         *string  `json:"short"`
	Type          string   `json:"type"`
	Description   string   `json:"description"`
	RawDefault    *string  `json:"rawDefault"`
	Choices       []string `json:"choices,omitempty"`
	Group         string   `json:"group"`
	Scope         string   `json:"scope"`
	Widget        string   `json:"widget"`
	Default       any      `json:"default"`
	Builtin       []string `json:"builtin,omitempty"`
	Note          string   `json:"note,omitempty"`
	Placeholder   string   `json:"placeholder,omitempty"`
	Secret        bool     `json:"secret,omitempty"`
	PathKind      string   `json:"pathKind,omitempty"`
	Managed       bool     `json:"managed,omitempty"`
	ManagedValue  any      `json:"managedValue,omitempty"`
	ManagedReason string   `json:"managedReason,omitempty"`
}

var groups = []Group{
	{"connection", "Server connection", "server"},
	{"source-server", "Source Immich server", "server"},
	{"destination", "Destination", "folder"},
	{"albums", "Albums & tags", "album"},
	{"filters", "What to include", "filter"},
	{"stacking", "Stacking & pairing", "stack"},
	{"behavior", "Behaviour", "gear"},
	{"logging", "Logging & config", "log"},
	{"other", "Other flags", "dots"},
}

var groupOf = map[string]string{
	"server": "connection", "api-key": "connection", "admin-api-key": "connection",
	"skip-verify-ssl": "connection", "client-timeout": "connection", "device-uuid": "connection",
	"api-trace": "connection", "time-zone": "connection",
	"write-to-folder": "destination",
	"into-album":      "albums", "folder-as-album": "albums", "album-path-joiner": "albums",
	"folder-as-tags": "albums", "tag": "albums", "session-tag": "albums", "takeout-tag": "albums",
	"people-tag": "albums", "sync-albums": "albums", "include-untitled-albums": "albums",
	"partner-shared-album": "albums", "album-picasa": "albums", "memories": "albums",
	"from-album-name": "filters",
	"date-range":      "filters", "include-extensions": "filters", "exclude-extensions": "filters",
	"include-type": "filters", "ban-file": "filters", "recursive": "filters",
	"include-archived": "filters", "include-partner": "filters", "include-trashed": "filters",
	"include-unmatched": "filters", "ignore-sidecar-files": "filters", "date-from-name": "filters",
	"manage-burst": "stacking", "manage-heic-jpeg": "stacking", "manage-raw-jpeg": "stacking",
	"manage-epson-fastfoto": "stacking",
	"dry-run":               "behavior", "overwrite": "behavior", "pause-immich-jobs": "behavior",
	"concurrent-tasks": "behavior", "on-errors": "behavior",
	"log-file": "logging", "log-level": "logging", "log-type": "logging", "config": "logging",
	"save-config": "logging", "no-ui": "logging",
}

// from-immich flags: the connection ones describe the source server, the rest filter.
var fromConn = map[string]bool{
	"from-server": true, "from-api-key": true, "from-admin-api-key": true, "from-skip-verify-ssl": true,
	"from-client-timeout": true, "from-device-uuid": true, "from-api-trace": true, "from-time-zone": true,
	"from-pause-immich-jobs": true, "from-dry-run": true,
}

var typeChoices = map[string][]string{
	"folderMode":  {"NONE", "FOLDER", "PATH"},
	"IncludeType": {"", "IMAGE", "VIDEO"},
}

// Flags the UI sets itself so it can follow progress.
var managed = map[string]struct {
	value  any
	reason string
}{
	"no-ui":    {true, "The UI reads progress from the log, so immich-go's terminal UI is turned off."},
	"log-type": {"JSON", "Forced to JSON so every event can be parsed and shown live."},
}

type meta struct{ title, blurb, icon string }

var sourceMeta = map[string]meta{
	"from-folder":        {"Local folder", "Any folder of photos & videos on disk or a network share.", "folder"},
	"from-google-photos": {"Google Photos Takeout", "Takeout .zip files or the extracted folder. Albums, dates and people come from the JSON side files.", "google"},
	"from-icloud":        {"iCloud export", "An iCloud Photos takeout folder or zip, memories included.", "cloud"},
	"from-picasa":        {"Picasa", "Picasa folders; album names are read from .picasa.ini.", "picasa"},
	"from-immich":        {"Another Immich server", "Copy assets from one Immich server (or account) to another, with filters.", "server"},
}
var sourceOrder = []string{"from-folder", "from-google-photos", "from-icloud", "from-picasa", "from-immich"}

var modeMeta = map[string]meta{
	"upload":  {"Upload", "Send photos to your Immich server.", "upload"},
	"archive": {"Archive", "Write photos into a dated folder tree on disk, no server needed.", "archive"},
	"stack":   {"Stack", "Group bursts, RAW+JPEG and HEIC+JPEG pairs already on the server.", "stack"},
}
var modeOrder = []string{"upload", "archive", "stack"}

// commands the UI does not offer
var skipCommands = map[string]bool{"help": true, "completion": true, "version": true}

// BuildSchema walks the cobra command tree below root.
func BuildSchema(root *cobra.Command) *Schema {
	s := &Schema{Version: app.Version, Groups: groups}
	for _, c := range root.Commands() {
		if skipCommands[c.Name()] || c.Hidden {
			continue
		}
		m := &Mode{ID: c.Name(), Description: firstNonEmpty(c.Long, c.Short)}
		if mm, ok := modeMeta[c.Name()]; ok {
			m.Title, m.Blurb, m.Icon = mm.title, mm.blurb, mm.icon
		} else {
			m.Title, m.Blurb, m.Icon = c.Name(), c.Short, "dots"
		}
		subs := visibleCommands(c)
		if len(subs) == 0 {
			m.Sources = append(m.Sources, buildSource(c, nil))
		} else {
			for _, sc := range subs {
				m.Sources = append(m.Sources, buildSource(sc, ptr(sc.Name())))
			}
			slices.SortStableFunc(m.Sources, func(a, b *Source) int { return orderOf(sourceOrder, *a.ID) - orderOf(sourceOrder, *b.ID) })
		}
		s.Modes = append(s.Modes, m)
	}
	slices.SortStableFunc(s.Modes, func(a, b *Mode) int { return orderOf(modeOrder, a.ID) - orderOf(modeOrder, b.ID) })
	return s
}

func buildSource(c *cobra.Command, id *string) *Source {
	src := &Source{ID: id, Description: c.Short, Command: commandPath(c), Positional: parsePositional(c.Use)}
	if id != nil {
		if sm, ok := sourceMeta[*id]; ok {
			src.Title, src.Blurb, src.Icon = sm.title, sm.blurb, sm.icon
		} else {
			src.Title, src.Blurb, src.Icon = *id, c.Short, "dots"
		}
	} else if mm, ok := modeMeta[c.Name()]; ok {
		src.Title = mm.title
	} else {
		src.Title = c.Name()
	}
	seen := map[string]bool{}
	add := func(fs *pflag.FlagSet, scope string) {
		fs.VisitAll(func(pf *pflag.Flag) {
			if seen[pf.Name] || pf.Hidden || pf.Name == "help" {
				return
			}
			seen[pf.Name] = true
			f := decorate(readFlag(pf))
			f.Scope = scope
			src.Flags = append(src.Flags, f)
		})
	}
	add(c.LocalFlags(), "command")
	add(c.InheritedFlags(), "global")
	return src
}

var (
	reDefault  = regexp.MustCompile(`\s*\(default:? (.*)\)\s*$`)
	rePossible = regexp.MustCompile(`(?i)Possible values:\s*([^.(]+)`)
	reQuoted   = regexp.MustCompile(`'([^']*)'`)
)

// readFlag reads a pflag the way cobra prints it in --help.
func readFlag(pf *pflag.Flag) *Flag {
	typ, usage := pflag.UnquoteUsage(pf)
	if typ == "" {
		typ = "bool"
	}
	f := &Flag{Name: pf.Name, Type: typ}
	if pf.Shorthand != "" {
		f.Short = ptr(pf.Shorthand)
	}
	desc := strings.Join(strings.Fields(usage), " ")
	// some usages carry a hand-written "(default: X)"
	if m := reDefault.FindStringSubmatchIndex(desc); m != nil {
		f.RawDefault = ptr(strings.Trim(desc[m[2]:m[3]], `"`))
		desc = strings.TrimSpace(desc[:m[0]])
	} else if !zeroDefault(pf.DefValue) {
		f.RawDefault = ptr(pf.DefValue)
	}
	f.Description = desc
	if m := rePossible.FindStringSubmatch(desc); m != nil {
		for _, c := range strings.Split(m[1], ",") {
			if c = strings.TrimSpace(c); c != "" {
				f.Choices = append(f.Choices, c)
			}
		}
	}
	return f
}

// zeroDefault mirrors pflag: zero values are not printed as "(default …)".
func zeroDefault(v string) bool {
	switch v {
	case "", "false", "<nil>", "0", "[]", "0s":
		return true
	}
	return false
}

func decorate(f *Flag) *Flag {
	n, t := f.Name, f.Type
	switch {
	case groupOf[n] != "":
		f.Group = groupOf[n]
	case strings.HasPrefix(n, "from-") && fromConn[n]:
		f.Group = "source-server"
	case strings.HasPrefix(n, "from-"):
		f.Group = "filters"
	default:
		f.Group = "other"
	}
	raw := ""
	if f.RawDefault != nil {
		raw = *f.RawDefault
	}

	switch t {
	case "bool":
		f.Widget, f.Default = "bool", raw == "true"
	case "int":
		f.Widget = "number"
		if i, err := strconv.Atoi(raw); err == nil {
			f.Default = i
		}
	case "strings", "FileList", "ExtensionList":
		f.Widget, f.Default = "list", []string{}
		if t == "FileList" && raw != "" {
			for _, m := range reQuoted.FindAllStringSubmatch(raw, -1) {
				f.Builtin = append(f.Builtin, m[1])
			}
			f.Note = "Built-in patterns stay active; anything you add is appended."
		}
		if t == "ExtensionList" {
			f.Placeholder = ".jpg"
		}
	case "date-range":
		f.Widget, f.Default = "daterange", ""
	case "duration":
		f.Widget, f.Default, f.Placeholder = "text", raw, "e.g. 20m, 1h30m"
	default:
		f.Widget, f.Default = "text", raw
	}

	if f.Choices != nil {
		f.Widget = "select"
	} else if c, ok := typeChoices[t]; ok {
		f.Widget, f.Choices = "select", c
	}
	if t == "IncludeType" {
		f.Default = "" // "(default: all)" is prose, not a value
	}
	if n == "log-level" || n == "from-log-level" {
		f.Widget, f.Choices = "select", []string{"DEBUG", "INFO", "WARN", "ERROR"}
	}
	if t == "OnErrorsFlag" {
		f.Widget, f.Default = "onerrors", firstNonEmpty(raw, "stop")
	}
	if strings.HasSuffix(n, "api-key") {
		f.Widget, f.Secret = "secret", true
	}
	switch n {
	case "write-to-folder":
		f.Widget, f.PathKind = "path", "dir"
	case "log-file":
		f.Widget, f.PathKind, f.Placeholder = "path", "file-save", "Leave empty: the UI keeps a log per run"
	case "config":
		f.Widget, f.PathKind = "path", "file"
	case "server", "from-server":
		f.Placeholder = "http://192.168.1.10:2283"
	case "date-range", "from-date-range":
		f.Placeholder = "2023  ·  2023-06  ·  2023-06-01  ·  2023-01-01,2023-06-30"
	case "tag":
		f.Placeholder = "holidays/2024"
	}
	if m, ok := managed[n]; ok {
		f.Managed, f.ManagedValue, f.ManagedReason = true, m.value, m.reason
	}
	return f
}

// parsePositional reads "from-folder [flags] <path>..." style Use lines.
func parsePositional(use string) *Positional {
	fields := strings.Fields(use)
	if len(fields) < 2 {
		return nil
	}
	after := strings.TrimSpace(strings.ReplaceAll(strings.Join(fields[1:], " "), "[flags]", ""))
	if after == "" || after == "[command]" {
		return nil
	}
	p := &Positional{Label: after, Multiple: strings.Contains(after, "...") || strings.Contains(after, "|"), Accepts: "dir"}
	if strings.Contains(strings.ToLower(after), ".zip") {
		p.Accepts = "dir-or-zip"
	}
	return p
}

func (s *Schema) findSource(mode string, source *string) *Source {
	for _, m := range s.Modes {
		if m.ID != mode {
			continue
		}
		for _, src := range m.Sources {
			if (src.ID == nil && (source == nil || *source == "")) || (src.ID != nil && source != nil && *src.ID == *source) {
				return src
			}
		}
	}
	return nil
}

func visibleCommands(c *cobra.Command) []*cobra.Command {
	var out []*cobra.Command
	for _, sc := range c.Commands() {
		if !sc.Hidden && !skipCommands[sc.Name()] {
			out = append(out, sc)
		}
	}
	return out
}

func commandPath(c *cobra.Command) []string {
	var p []string
	for ; c != nil && c.HasParent(); c = c.Parent() {
		p = append([]string{c.Name()}, p...)
	}
	return p
}

func orderOf(order []string, id string) int {
	if i := slices.Index(order, id); i >= 0 {
		return i
	}
	return 99
}

func firstNonEmpty(s ...string) string {
	for _, x := range s {
		if strings.TrimSpace(x) != "" {
			return x
		}
	}
	return ""
}

func ptr[T any](v T) *T { return &v }
