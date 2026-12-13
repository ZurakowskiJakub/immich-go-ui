package config

import (
	"github.com/spf13/cobra"
	"github.com/spf13/pflag"
)

// CommandVisitor is a function type for visiting commands during traversal
type CommandVisitor func(cmd *cobra.Command, path []string) map[string]any

// TraverseCommands recursively traverses cobra commands and calls the visitor for each,
// building nested maps for subcommands
func TraverseCommands(cmd *cobra.Command, path []string, visitor CommandVisitor) map[string]any {
	m := visitor(cmd, path)
	for _, c := range cmd.Commands() {
		if !c.IsAvailableCommand() || c.IsAdditionalHelpTopicCommand() {
			continue
		}
		subM := TraverseCommands(c, append(path, c.Name()), visitor)
		if len(subM) > 0 {
			m[c.Name()] = subM
		}
	}
	return m
}

// NotConfigurable marks a flag that only makes sense on the command line,
// such as --ui: it is left out of configuration files and their documentation.
const NotConfigurable = "immich-go/not-configurable"

// MarkNotConfigurable sets the NotConfigurable annotation on the named flags.
func MarkNotConfigurable(fs *pflag.FlagSet, names ...string) {
	for _, n := range names {
		_ = fs.SetAnnotation(n, NotConfigurable, []string{"true"})
	}
}

// IsConfigurable tells whether a flag belongs in configuration files.
func IsConfigurable(f *pflag.Flag) bool {
	_, skip := f.Annotations[NotConfigurable]
	return f.Name != "config" && f.Name != "help" && !skip
}

func ToMap(cmd *cobra.Command) map[string]any {
	return TraverseCommands(cmd, []string{}, func(cmd *cobra.Command, path []string) map[string]any {
		m := map[string]any{}
		if cmd.HasPersistentFlags() {
			fs := cmd.PersistentFlags()
			fs.VisitAll(func(f *pflag.Flag) {
				if IsConfigurable(f) {
					m[f.Name] = f.Value
				}
			})
		}

		if cmd.HasFlags() {
			fs := cmd.Flags()
			fs.VisitAll(func(f *pflag.Flag) {
				if IsConfigurable(f) {
					m[f.Name] = f.Value
				}
			})
		}
		return m
	})
}
