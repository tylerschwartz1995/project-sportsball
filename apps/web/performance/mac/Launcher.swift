// Small Mac front end for the same local reporter used from Terminal.
// Only exit codes cross the UI boundary. Login stays in the official Vercel CLI.
import AppKit

@MainActor
final class Launcher: NSObject, NSApplicationDelegate {
    let report = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".sportsball/performance/index.html")
    let panel = NSPanel(contentRect: NSRect(x: 0, y: 0, width: 354, height: 96),
                        styleMask: [.titled], backing: .buffered, defer: false)
    let label = NSTextField(wrappingLabelWithString: "")
    let spinner = NSProgressIndicator()
    var task: Process?

    func applicationDidFinishLaunching(_ notification: Notification) {
        panel.title = "Sportsball Performance"
        panel.center()
        spinner.style = .spinning
        spinner.frame = NSRect(x: 20, y: 32, width: 32, height: 32)
        label.frame = NSRect(x: 68, y: 18, width: 268, height: 50)
        panel.contentView?.addSubview(spinner)
        panel.contentView?.addSubview(label)
        refresh()
    }

    func refresh(login: Bool = false) {
        guard let resources = Bundle.main.resourceURL,
              let scope = Bundle.main.object(forInfoDictionaryKey: "SportsballScope") as? String else {
            finish(11)
            return
        }
        let process = Process()
        task = process
        process.currentDirectoryURL = resources
        process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        process.arguments = ["node", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
                             "performance/refresh.mjs", scope] + (login ? ["--login"] : [])
        process.environment = [
            "HOME": FileManager.default.homeDirectoryForCurrentUser.path,
            "PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
            "TMPDIR": NSTemporaryDirectory(), "NO_COLOR": "1"
        ]
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        process.terminationHandler = { finished in
            let status = finished.terminationStatus
            DispatchQueue.main.async { self.finish(status) }
        }
        label.stringValue = login
            ? "Finish signing in to Vercel in your browser. Your report will open when it’s ready."
            : "Checking the last 55 minutes of production activity…"
        panel.makeKeyAndOrderFront(nil)
        spinner.startAnimation(nil)
        do { try process.run() } catch { finish(11) }
    }

    func finish(_ status: Int32) {
        task = nil
        spinner.stopAnimation(nil)
        panel.orderOut(nil)
        let saved = FileManager.default.fileExists(atPath: report.path)
        if status != 0 || !saved {
            let alert = NSAlert()
            switch status {
            case 10:
                alert.messageText = "Connect Vercel to refresh Sportsball"
                alert.informativeText = "Sign in through your browser to read recent production logs. The report stays on this Mac. You can also open a saved report offline."
                alert.addButton(withTitle: "Sign In")
            case 12:
                alert.messageText = "No recent measurements"
                alert.informativeText = "The last 55 minutes of available logs contained no performance measurements. Saved history is unchanged."
            case 13:
                alert.messageText = "Couldn’t verify the Sportsball project"
                alert.informativeText = "Check that this Vercel account can access the configured team. No logs were imported."
            default:
                alert.messageText = "Couldn’t refresh Sportsball"
                alert.informativeText = "Check your connection and Vercel sign-in. If the problem continues, reinstall the launcher using the web performance guide."
            }
            if saved { alert.addButton(withTitle: "Open Saved Report") }
            alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
            NSApp.activate(ignoringOtherApps: true)
            let choice = alert.runModal()
            if status == 10 && choice == .alertFirstButtonReturn {
                refresh(login: true)
                return
            }
            let openSaved: NSApplication.ModalResponse = status == 10 ? .alertSecondButtonReturn : .alertFirstButtonReturn
            if !saved || choice != openSaved {
                NSApp.terminate(nil)
                return
            }
        }
        if !NSWorkspace.shared.open(report) {
            NSWorkspace.shared.activateFileViewerSelecting([report])
        }
        NSApp.terminate(nil)
    }

    func applicationWillTerminate(_ notification: Notification) {
        if task?.isRunning == true { task?.terminate() }
    }
}

@main
struct SportsballPerformance {
    @MainActor static func main() {
        let app = NSApplication.shared
        let launcher = Launcher()
        app.setActivationPolicy(.regular)
        app.delegate = launcher
        withExtendedLifetime(launcher) { app.run() }
    }
}
