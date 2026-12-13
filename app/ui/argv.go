package ui

import (
	"fmt"
	"strconv"
	"strings"
)

// FormState is what the browser sends to start a run: flag values by name and
// the positional arguments (folders, zip files).
type FormState struct {
	Values map[string]any `json:"values"`
	Args   []string       `json:"args"`
}

// BuildArgv turns a form state into an immich-go argv. It mirrors web/args.js,
// which builds the command preview in the browser, so both agree.
func BuildArgv(src *Source, st FormState, mask bool) []string {
	argv := append([]string{}, src.Command...)
	for _, f := range src.Flags {
		if f.Managed {
			if f.ManagedValue == nil || f.Name == "log-file" {
				continue
			}
			if b, ok := f.ManagedValue.(bool); ok && b {
				argv = append(argv, "--"+f.Name)
			} else {
				argv = append(argv, fmt.Sprintf("--%s=%s", f.Name, jsString(f.ManagedValue)))
			}
			continue
		}
		v, ok := st.Values[f.Name]
		if !ok || isDefault(f, v) {
			continue
		}
		show := func(x string) string {
			if mask && f.Secret {
				return maskSecret(x)
			}
			return x
		}
		switch f.Widget {
		case "bool":
			if truthy(v) {
				argv = append(argv, "--"+f.Name)
			} else {
				argv = append(argv, "--"+f.Name+"=false")
			}
		case "list":
			items := listItems(v)
			if f.Type == "ExtensionList" {
				argv = append(argv, "--"+f.Name+"="+strings.Join(items, ","))
			} else {
				for _, it := range items {
					argv = append(argv, "--"+f.Name+"="+show(it))
				}
			}
		default:
			argv = append(argv, "--"+f.Name+"="+show(jsString(v)))
		}
	}
	for _, a := range st.Args {
		if a = strings.TrimSpace(a); a != "" {
			argv = append(argv, a)
		}
	}
	return argv
}

// isDefault reports whether a form value is the flag's default, so it can be
// left off the command line.
func isDefault(f *Flag, v any) bool {
	if v == nil {
		return true
	}
	switch f.Widget {
	case "bool":
		def, _ := f.Default.(bool)
		return truthy(v) == def
	case "list":
		return len(listItems(v)) == 0
	case "number":
		if s, ok := v.(string); ok && s == "" {
			return true
		}
		n, ok := toFloat(v)
		d, dok := toFloat(f.Default)
		return ok && dok && n == d
	default:
		s := jsString(v)
		return s == "" || s == jsString(f.Default)
	}
}

func listItems(v any) []string {
	arr, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(arr))
	for _, x := range arr {
		if s := strings.TrimSpace(jsString(x)); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func truthy(v any) bool {
	switch x := v.(type) {
	case nil:
		return false
	case bool:
		return x
	case string:
		return x != ""
	case float64:
		return x != 0
	default:
		return true
	}
}

func toFloat(v any) (float64, bool) {
	switch x := v.(type) {
	case float64:
		return x, true
	case int:
		return float64(x), true
	case string:
		f, err := strconv.ParseFloat(x, 64)
		return f, err == nil
	}
	return 0, false
}

// jsString formats a JSON value the way JavaScript's String() would.
func jsString(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		return x
	case bool:
		return strconv.FormatBool(x)
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	case int:
		return strconv.Itoa(x)
	default:
		return fmt.Sprint(x)
	}
}

func maskSecret(s string) string {
	if len(s) <= 6 {
		return "••••••"
	}
	return s[:3] + "••••••" + s[len(s)-2:]
}
