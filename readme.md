# Immich-Go: Upload Your Photos to Your Immich Server

**Immich-Go** is an open-source tool designed to streamline uploading large photo collections to your self-hosted Immich server.

> ✅ Compatible with Immich V2 and **V3**<br>
> ⚠️ This is an early version, not yet extensively tested<br>
> ⚠️ Keep a backup copy of your files for safety<br>

## 🌟 Key Features

- **Immich V3 Ready**: Full compatibility with Immich V2 and V3
- **Simple Installation**: No NodeJS or Docker required
- **Multiple Sources**: Upload from Google Photos Takeouts, iCloud, local folders, ZIP archives, and other Immich servers
- **Large Collections**: Successfully handles 100,000+ photos
- **Smart Management**: Duplicate detection, burst photo stacking, RAW+JPEG handling
- **Cross-Platform**: Available for Windows, macOS, Linux, and FreeBSD
- **Web Interface**: `immich-go --ui` opens a local page to set up a run and follow it live. [See below](#%EF%B8%8F-web-interface)

## 🚀 Quick Start

### 1. Install Immich-Go
Download the pre-built binary for your system from the [GitHub releases page](https://github.com/simulot/immich-go/releases).

### 2. Basic Usage
```bash
# Upload photos from a local folder
immich-go upload from-folder --server=http://your-ip:2283 --api-key=your-api-key /path/to/your/photos

# Upload Google Photos takeout
immich-go upload from-google-photos --server=http://your-ip:2283 --api-key=your-api-key /path/to/takeout-*.zip

# Archive photos from Immich server
immich-go archive from-immich --from-server=http://your-ip:2283 --from-api-key=your-api-key --write-to-folder=/path/to/archive
```

### 3. Requirements
- A running Immich server with API access
- API key with appropriate permissions ([see full list](docs/installation.md#api-permissions))

> ⚠️ **Breaking Change (v0.32.0)**: The `ReplaceAsset` API method has been removed. The `asset.replace` permission is no longer needed. If your API key includes it, it will be ignored by the server. Use `asset.copy` instead for asset duplication needs.

## 🖥️ Web Interface

Prefer not to assemble command lines? Start the web interface:

```bash
immich-go --ui
```

It opens `http://127.0.0.1:4783/` in your browser. Nothing else to install: the page is built into the `immich-go` binary.

![Upload in progress in the immich-go web interface](docs/ui/ui-progress.png)

**Set up.** Pick what to do (upload, archive or stack) and where the photos come from. Then choose a folder and which files in it to read: a pattern such as `takeout-*.zip` (the default for Google Photos) picks up every part of a split takeout at once, and you can type your own (`*.zip`, `google*`) or leave it empty for the whole folder. The list under it shows every file the pattern matches, using the same rules as `immich-go`, so you see what will be read before you start. Enter the server address and API key, then use **Test connection** to check both before you start. The most used options are on the page; **All options** lists every flag `immich-go` accepts, with its description and default, and a search box. **Show command** displays the exact command line the page will run, so you can copy it into a script later.

![Set-up page: a takeout folder with the takeout-*.zip pattern and the three zips it picks up](docs/ui/ui-setup.png)

**Progress.** While a run is going you see:
- the stage it has reached (connect, read server, scan files, upload, tidy up), the count of handled files, speed and time left;
- a contact sheet with one square per file, coloured by outcome (uploaded, already on the server, skipped, error). Click a colour to filter the activity list;
- the activity list, file by file (uploaded, added to album, tagged, stacked...), the errors with their reasons, and a Details tab with the run's settings, the command, the final report and the console output;
- a **Stop** button.

**History** keeps your last 50 runs. You can reopen any of them or download its log.

### Options

| Flag | Default | Description |
|------|---------|-------------|
| `--ui` | | Open the web interface |
| `--ui-port` | `4783` | Port to listen on |
| `--ui-no-browser` | | Print the address instead of opening a browser (useful over SSH: forward the port, then open the address on your machine) |

### How it works

- `immich-go --ui` starts a small web server on `127.0.0.1` only. Every launch creates a new random token, which the page must send with each request. Other websites open in your browser can't drive it, and other machines can't reach it.
- The page's form is built from `immich-go`'s own command definitions: every command, source and flag, with its description, type and default. When `immich-go` gains a flag, the page shows it.
- **Start** runs this same `immich-go` executable with the command and flags you chose, plus `--no-ui --log-type=JSON --log-file=<file>`. The run is exactly what you would get on the command line.
- The server reads the JSON log as it is written: files found, uploaded, skipped, in error, albums and tags created... It also reads the progress line `immich-go` prints. It sends the updates to the page with Server-Sent Events about four times a second.
- Run logs and history are kept in `~/.immich-go-ui/` (`logs/` and `history.json`). API keys are hidden in the displayed command, and the page remembers keys only if you tick **Remember API keys in this browser**.
- The interface code lives in [`app/ui`](app/ui): the Go server, and the page itself (`app/ui/web`, plain HTML, CSS and JavaScript, embedded with `go:embed`).

## 🙈 Skip System Files

- Use `--ban-file` to exclude junk artifacts. Patterns ending with `/` apply to directories (for example, `--ban-file .Spotlight-V100/`), while patterns without the trailing slash apply to individual files (for example, `--ban-file .DS_Store`).
- Immich-Go ships with sensible defaults that already skip common clutter such as `@eaDir/`, `@__thumb/`, `SYNOFILE_THUMB_*.*`, `Lightroom Catalog/`, `thumbnails/`, `.DS_Store`, `/._*`, `.Spotlight-V100/`, `.photostructure/`, and `Recently Deleted/`.
- Add additional patterns as needed to keep uploads focused on real photos. See the [banned files reference](docs/technical.md#banned-files) for details.

## 📚 Documentation

| Topic | Description |
|-------|-------------|
| [Installation](docs/installation.md) | Detailed installation instructions for all platforms |
| [Commands](docs/commands/) | Complete command reference and options |
| [Configuration](docs/configuration.md) | Configuration options and environment variables |
| [Examples](docs/examples.md) | Common use cases and practical examples |
| [Best Practices](docs/best-practices.md) | Tips for optimal performance and reliability |
| [Technical Details](docs/technical.md) | File processing, metadata handling, and advanced features |
| [Upload Commands Overview](docs/upload-commands-overview.md) | How `immich-go` processes files from different sources |
| [Release Notes](docs/releases/) | Version history and release notes |

## ✨ How immich-go Works

`immich-go` offers a versatile set of commands to handle your photo and video uploads. Whether you're uploading from a simple folder, migrating from a Google Photos Takeout, or transferring assets between Immich servers, the tool provides intelligent features to preserve your metadata and organization.

Here's a brief overview of the main upload commands:

*   **`from-folder`**: The basic command for uploading from any local folder. It can create albums from your directory structure and read XMP sidecar files.
*   **`from-google-photos`**: A powerful command to migrate from a Google Photos Takeout. It intelligently matches photos with their JSON metadata to preserve albums, descriptions, and locations.
*   **`from-immich`**: A server-to-server migration tool that allows you to copy assets between two Immich instances with fine-grained filtering.
*   **`from-picasa`**: A specialized version of `from-folder` that automatically reads `.picasa.ini` files to restore your Picasa album organization.
*   **`from-icloud`**: Another specialized command that handles the complexity of an iCloud Photos takeout, correctly identifying creation dates and album structures from the included CSV files.

### Leveraging Immich's Features

`immich-go` is more than just an uploader; it intelligently interacts with the Immich server to preserve your library's structure:

*   **Albums and Tags**: Automatically creates albums and tags on the server to match your source organization.
*   **Stacking**: Groups related images, like RAW+JPEG pairs or photo bursts, into stacks.
*   **Duplicate Detection**: Avoids re-uploading files that already exist on the server.
*   **Efficient Uploads**: Can pause Immich's background jobs (like thumbnailing) during an upload for better performance.

For a detailed explanation of how each upload command works, please see the [Upload Commands Overview](docs/upload-commands-overview.md).

## 🎯 Popular Use Cases

- **Google Photos Migration**: [Complete guide](docs/best-practices.md#google-photos-migration)
- **iCloud Import**: [Step-by-step instructions](docs/examples.md#icloud-import)
- **Server Migration**: [Transfer between Immich instances](docs/examples.md#server-migration)
- **Bulk Organization**: [Stacking and tagging strategies](docs/best-practices.md#organization-strategies)

## 💡 Support the Project

- [GitHub Sponsor](https://github.com/sponsors/simulot)
- [PayPal Donation](https://www.paypal.com/donate/?hosted_button_id=VGU2SQE88T2T4)


## 🤝 Contributing

Contributions are welcome! Please see our [contributing guidelines](CONTRIBUTING.md) for details.

## 📄 License

This project is licensed under the terms specified in the [LICENSE](LICENSE) file.

---

**Need help?** Check our [documentation](docs/) or open an issue on GitHub.
