package ui

// eventDef maps a file-journal message (internal/fileevent) as it appears in the
// JSON log "msg" field to a stable key and a category the UI groups by.
type eventDef struct {
	Key string
	Cat string
}

// Categories: discovered (photos & videos found), side (other files found),
// processed, skipped (already on the server), discarded, error, info.
var eventsByMsg = map[string]eventDef{
	// discovery: assets
	"discovered image": {"discoveredImage", "discovered"},
	"discovered video": {"discoveredVideo", "discovered"},
	// discovery: non assets
	"discovered sidecar":          {"discoveredSidecar", "side"},
	"discovered metadata":         {"discoveredMetadata", "side"},
	"discovered unknown file":     {"discoveredUnknown", "side"},
	"discovered banned file":      {"discoveredBanned", "side"},
	"discovered unsupported file": {"discoveredUnsupported", "side"},
	// processed
	"uploaded successfully": {"uploaded", "processed"},
	"server asset upgraded": {"upgraded", "processed"},
	"metadata updated":      {"metadataUpdated", "processed"},
	"file archived":         {"archived", "processed"},
	// skipped / discarded
	"server has duplicate":      {"serverDuplicate", "skipped"},
	"discarded server better":   {"serverBetter", "skipped"},
	"discarded banned":          {"discardedBanned", "discarded"},
	"discarded unsupported":     {"discardedUnsupported", "discarded"},
	"discarded filtered":        {"discardedFiltered", "discarded"},
	"discarded local duplicate": {"localDuplicate", "discarded"},
	"discarded not selected":    {"notSelected", "discarded"},
	// errors
	"upload failed":         {"uploadFailed", "error"},
	"server error":          {"serverError", "error"},
	"file access error":     {"fileAccessError", "error"},
	"incomplete processing": {"incomplete", "error"},
	// informational
	"associated metadata": {"associatedMetadata", "info"},
	"missing metadata":    {"missingMetadata", "info"},
	"stacked":             {"stacked", "info"},
	"added to album":      {"addedToAlbum", "info"},
	"tagged":              {"tagged", "info"},
	"live photo":          {"livePhoto", "info"},
}
