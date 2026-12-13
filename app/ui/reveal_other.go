//go:build !windows

package ui

import (
	"os/exec"
	"path/filepath"
	"runtime"
)

// reveal shows the file in the system's file manager.
func reveal(target string) {
	var cmd *exec.Cmd
	if runtime.GOOS == "darwin" {
		cmd = exec.Command("open", "-R", target)
	} else {
		cmd = exec.Command("xdg-open", filepath.Dir(target))
	}
	_ = cmd.Start()
}
