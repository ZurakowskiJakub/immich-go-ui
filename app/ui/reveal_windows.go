//go:build windows

package ui

import (
	"os/exec"
	"syscall"
)

// reveal opens Explorer with the file selected. Explorer parses its own
// command line, so the path is quoted by hand.
func reveal(target string) {
	cmd := exec.Command("explorer.exe")
	cmd.SysProcAttr = &syscall.SysProcAttr{CmdLine: `explorer.exe /select,"` + target + `"`}
	_ = cmd.Start()
}
