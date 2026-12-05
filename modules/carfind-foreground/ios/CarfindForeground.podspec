Pod::Spec.new do |s|
  s.name           = 'CarfindForeground'
  s.version        = '1.0.0'
  s.summary        = 'Keeps CarFind live check running in the background.'
  s.description    = 'On iOS the audio background mode keeps the app running; this module has nothing to start.'
  s.license        = 'UNLICENSED'
  s.author         = 'CarFind'
  s.homepage       = 'https://github.com/ahmedgamalalzatary/carfind-mobile'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/ahmedgamalalzatary/carfind-mobile.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CallKit'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
