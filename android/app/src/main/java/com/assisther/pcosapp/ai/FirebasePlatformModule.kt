package com.assisther.pcosapp.ai

import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class FirebasePlatformModule(
  reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  companion object {
    private const val TAG = "FirebasePlatform"
    private const val MODULE_NAME = "FirebasePlatform"
  }

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val auth: FirebaseAuth by lazy { Firebase.auth }
  private val db by lazy { Firebase.firestore }

  override fun getName(): String = MODULE_NAME

  override fun invalidate() {
    super.invalidate()
    scope.cancel()
  }

  private fun userToMap(user: FirebaseUser) = Arguments.createMap().apply {
    putString("uid", user.uid)
    putString("email", user.email ?: "")
    putString("displayName", user.displayName ?: "")
    putBoolean("isAnonymous", user.isAnonymous)
  }

  // ── Firebase Authentication ───────────────────────────────────────────────

  @ReactMethod
  fun getCurrentUser(promise: Promise) {
    val user = auth.currentUser
    if (user == null) {
      promise.resolve(null)
    } else {
      promise.resolve(userToMap(user))
    }
  }

  /**
   * Signs in with email + password, or automatically creates the account if it does not exist yet
   * (matching the iOS onboarding flow: "We'll sign you in or create your account automatically.").
   */
  @ReactMethod
  fun signInOrCreateWithEmail(email: String, password: String, promise: Promise) {
    scope.launch {
      try {
        val result = try {
          auth.signInWithEmailAndPassword(email.trim(), password).await()
        } catch (signInErr: Exception) {
          if (signInErr is FirebaseAuthInvalidUserException ||
              signInErr is FirebaseAuthInvalidCredentialsException
          ) {
            try {
              auth.createUserWithEmailAndPassword(email.trim(), password).await()
            } catch (createErr: Exception) {
              // If account already exists with a different password, surface the original sign-in error
              throw signInErr
            }
          } else {
            throw signInErr
          }
        }
        val user = result.user ?: throw IllegalStateException("Authentication succeeded without user")
        promise.resolve(userToMap(user))
      } catch (e: Exception) {
        Log.e(TAG, "signInOrCreateWithEmail failed", e)
        promise.reject("AUTH_ERROR", e.localizedMessage ?: "Authentication failed", e)
      }
    }
  }

  @ReactMethod
  fun signInAnonymously(promise: Promise) {
    scope.launch {
      try {
        val result = auth.signInAnonymously().await()
        val user = result.user ?: throw IllegalStateException("Anonymous sign-in returned no user")
        promise.resolve(userToMap(user))
      } catch (e: Exception) {
        Log.e(TAG, "signInAnonymously failed", e)
        promise.reject("AUTH_ANON_ERROR", e.localizedMessage ?: "Guest sign-in failed", e)
      }
    }
  }

  @ReactMethod
  fun signOut(promise: Promise) {
    try {
      auth.signOut()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("AUTH_SIGNOUT_ERROR", e.localizedMessage ?: "Sign out failed", e)
    }
  }

  // ── Cloud Firestore Backup & Restore (users/{uid}/backups/latest) ─────────

  @ReactMethod
  fun saveBackup(backupJson: String, promise: Promise) {
    scope.launch {
      try {
        val uid = auth.currentUser?.uid
          ?: throw IllegalStateException("Sign in required before backing up to Firestore")

        val data = hashMapOf(
          "payload" to backupJson,
          "schemaVersion" to 1,
          "updatedAt" to FieldValue.serverTimestamp(),
          "platform" to "android"
        )

        db.collection("users")
          .document(uid)
          .collection("backups")
          .document("latest")
          .set(data, SetOptions.merge())
          .await()

        val res = Arguments.createMap().apply {
          putBoolean("ok", true)
          putDouble("timestampMs", System.currentTimeMillis().toDouble())
        }
        promise.resolve(res)
      } catch (e: Exception) {
        Log.e(TAG, "saveBackup failed", e)
        promise.reject("FIRESTORE_BACKUP_ERROR", e.localizedMessage ?: "Cloud backup failed", e)
      }
    }
  }

  @ReactMethod
  fun loadBackup(promise: Promise) {
    scope.launch {
      try {
        val uid = auth.currentUser?.uid
          ?: throw IllegalStateException("Sign in required before restoring from Firestore")

        val snap = db.collection("users")
          .document(uid)
          .collection("backups")
          .document("latest")
          .get()
          .await()

        if (!snap.exists()) {
          promise.resolve(null)
          return@launch
        }

        val payload = snap.getString("payload") ?: ""
        val ts = snap.getTimestamp("updatedAt")?.toDate()?.time ?: 0L

        val res = Arguments.createMap().apply {
          putString("payload", payload)
          putDouble("timestampMs", ts.toDouble())
        }
        promise.resolve(res)
      } catch (e: Exception) {
        Log.e(TAG, "loadBackup failed", e)
        promise.reject("FIRESTORE_RESTORE_ERROR", e.localizedMessage ?: "Cloud restore failed", e)
      }
    }
  }
}
