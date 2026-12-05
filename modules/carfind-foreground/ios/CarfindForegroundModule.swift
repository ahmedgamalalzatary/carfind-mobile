import CallKit
import ExpoModulesCore

/// iOS keeps the app running while its audio session records (UIBackgroundModes "audio"),
/// so there is no service to start; the functions exist so JavaScript is the same on both.
public class CarfindForegroundModule: Module {
  private let callObserver = CXCallObserver()

  public func definition() -> ModuleDefinition {
    Name("CarfindForeground")

    Function("start") { (_: String, _: String) -> Bool in
      return true
    }

    Function("stop") { () -> Bool in
      return true
    }

    /// A phone or VoIP call is ringing or connected (no permission needed).
    Function("isInCall") { () -> Bool in
      return self.callObserver.calls.contains { !$0.hasEnded }
    }
  }
}
