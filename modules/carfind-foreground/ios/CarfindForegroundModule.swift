import ExpoModulesCore

/// iOS keeps the app running while its audio session records (UIBackgroundModes "audio"),
/// so there is no service to start; the functions exist so JavaScript is the same on both.
public class CarfindForegroundModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CarfindForeground")

    Function("start") { (_: String, _: String) -> Bool in
      return true
    }

    Function("stop") { () -> Bool in
      return true
    }
  }
}
