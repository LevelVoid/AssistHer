package com.assisther.pcosapp.ai

import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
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
import kotlinx.coroutines.withContext

class FirebasePlatformModule(
  private val reactContext: ReactApplicationContext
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
   * Native Android Google Sign-In via Credential Manager + Firebase Auth
   * (mirrors iOS AuthManager.signInWithGoogle).
   * Reads `default_web_client_id` generated from android/app/google-services.json.
   */
  @ReactMethod
  fun signInWithGoogle(promise: Promise) {
    scope.launch {
      try {
        val activity = reactContext.currentActivity
          ?: throw IllegalStateException("No active Activity available for Google Sign-In")

        val resId = reactContext.resources.getIdentifier(
          "default_web_client_id",
          "string",
          reactContext.packageName
        )
        if (resId == 0) {
          throw IllegalStateException(
            "Google Sign-In not yet configured in google-services.json. Enable Google in Firebase Console → Authentication → Sign-in method, add your SHA-1 fingerprint, and re-download google-services.json."
          )
        }
        val webClientId = reactContext.getString(resId)

        val googleIdOption = GetGoogleIdOption.Builder()
          .setFilterByAuthorizedAccounts(false)
          .setServerClientId(webClientId)
          .setAutoSelectEnabled(false)
          .build()

        val request = GetCredentialRequest.Builder()
          .addCredentialOption(googleIdOption)
          .build()

        val credentialManager = CredentialManager.create(activity)
        val credentialResponse = withContext(Dispatchers.Main) {
          credentialManager.getCredential(activity, request)
        }

        val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credentialResponse.credential.data)
        val firebaseCred = GoogleAuthProvider.getCredential(googleIdTokenCredential.idToken, null)
        val authResult = auth.signInWithCredential(firebaseCred).await()
        val user = authResult.user ?: throw IllegalStateException("Google Sign-In returned no user")

        promise.resolve(userToMap(user))
      } catch (e: Exception) {
        Log.e(TAG, "signInWithGoogle failed", e)
        promise.reject("GOOGLE_AUTH_ERROR", e.localizedMessage ?: "Google Sign-In failed", e)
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
