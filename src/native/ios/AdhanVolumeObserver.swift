import AVFoundation
import MediaPlayer

/// You Muslim — iOS hardware-key stop for the Adhan (best possible on iOS).
///
/// PLATFORM LIMITS, stated honestly:
/// - iOS gives apps NO access to the power / side button. No public API
///   reports it, and it cannot be intercepted. Pressing it locks the phone;
///   with the `audio` background mode the Adhan may keep playing, so do
///   not promise users a power-button stop on iPhone.
/// - Volume buttons: there is also no key-event API, BUT pressing Volume
///   Up/Down changes AVAudioSession.outputVolume. Observing that change
///   while the Adhan is playing is the standard approximation: we treat
///   the first volume change during playback as "stop", stop the player,
///   and restore the previous volume.
///
/// Wire-up: create the observer when Adhan playback starts (foreground
/// audio path) and call `stopObserving()` when it stops. Notification-
/// delivered Adhan (app in background) is a system sound file
/// (adhan.caf, <= 30 s) — the OS controls it and it cannot be
/// interrupted by this observer; it ends on its own at the file's end,
/// so ship a ~20 s caf to keep the 20-second contract.
final class AdhanVolumeObserver: NSObject {
    private var observation: NSKeyValueObservation?
    private var previousVolume: Float = 0
    private let onStopRequested: () -> Void

    init(onStopRequested: @escaping () -> Void) {
        self.onStopRequested = onStopRequested
        super.init()
    }

    func startObserving() {
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(true)
        previousVolume = session.outputVolume
        observation = session.observe(\.outputVolume, options: [.new]) { [weak self] session, _ in
            guard let self else { return }
            // Any hardware volume press during playback = stop.
            self.onStopRequested()
            // Restore the volume the press would otherwise have changed.
            self.setSystemVolume(self.previousVolume)
            _ = session
        }
        // An MPVolumeView must exist in the view hierarchy for programmatic
        // volume restore to work; add a hidden one in the root view.
    }

    func stopObserving() {
        observation?.invalidate()
        observation = nil
    }

    private func setSystemVolume(_ value: Float) {
        let volumeView = MPVolumeView()
        if let slider = volumeView.subviews.first(where: { $0 is UISlider }) as? UISlider {
            DispatchQueue.main.async { slider.value = value }
        }
    }

    /// Also stop on audio-session interruption (call, Siri, alarm):
    /// register for AVAudioSession.interruptionNotification and call
    /// onStopRequested() when .began arrives. Locking the phone usually
    /// interrupts / ducks audio too, which is the closest iOS gets to a
    /// power-button stop.
}
