package com.assisther.pcosapp

import android.app.Application
import com.assisther.pcosapp.ai.FirebaseAIHybridPackage
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          add(com.reactnativecommunity.webview.RNCWebViewPackage())
          add(FirebaseAIHybridPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    FirebaseApp.initializeApp(this)
    Firebase.appCheck.installAppCheckProviderFactory(
      if (BuildConfig.DEBUG) {
        DebugAppCheckProviderFactory.getInstance()
      } else {
        PlayIntegrityAppCheckProviderFactory.getInstance()
      }
    )
    loadReactNative(this)
  }
}
