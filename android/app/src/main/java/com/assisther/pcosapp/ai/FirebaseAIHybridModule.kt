package com.assisther.pcosapp.ai

import android.graphics.BitmapFactory
import android.util.Base64
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.ResponseStoppedException
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

@OptIn(PublicPreviewAPI::class)
class FirebaseAIHybridModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  companion object {
    private const val TAG = "FirebaseAIHybrid"
    private const val MODULE_NAME = "FirebaseAIHybrid"
    private const val EVENT_TOKEN = "FirebaseAIHybridToken"
    // Current Gemini 3+ cloud fallback model (used when on-device Gemini Nano is unavailable)
    private const val DEFAULT_CLOUD_MODEL = "gemini-3.5-flash"
  }

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  override fun getName(): String = MODULE_NAME

  override fun invalidate() {
    super.invalidate()
    scope.cancel()
  }

  private fun parseInferenceMode(mode: String?): InferenceMode {
    return when (mode?.lowercase()) {
      "only_on_device" -> InferenceMode.ONLY_ON_DEVICE
      "prefer_in_cloud" -> InferenceMode.PREFER_IN_CLOUD
      "only_in_cloud" -> InferenceMode.ONLY_IN_CLOUD
      else -> InferenceMode.PREFER_ON_DEVICE
    }
  }

  private fun buildModel(
    systemPrompt: String?,
    mode: InferenceMode,
    temperature: Float,
    maxOutputTokens: Int,
    jsonOutput: Boolean = false
  ): GenerativeModel {
    val ai = Firebase.ai(
      backend = GenerativeBackend.googleAI(),
      useLimitedUseAppCheckTokens = true
    )

    val config = generationConfig {
      this.temperature = temperature
      this.maxOutputTokens = maxOutputTokens
      if (jsonOutput) {
        this.responseMimeType = "application/json"
      }
    }

    val onDeviceConfig = OnDeviceConfig(mode = mode)

    val sysInstruction = if (!systemPrompt.isNullOrBlank()) {
      content { text(systemPrompt) }
    } else {
      null
    }

    return ai.generativeModel(
      modelName = DEFAULT_CLOUD_MODEL,
      generationConfig = config,
      systemInstruction = sysInstruction,
      onDeviceConfig = onDeviceConfig
    )
  }

  private fun emitToken(requestId: String, token: String) {
    if (!reactContext.hasActiveReactInstance()) return
    val params = Arguments.createMap().apply {
      putString("requestId", requestId)
      putString("token", token)
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(EVENT_TOKEN, params)
  }

  private fun buildResultMap(text: String, inferenceSource: String): com.facebook.react.bridge.WritableMap {
    return Arguments.createMap().apply {
      putString("text", text)
      putString("inferenceSource", inferenceSource)
      putString("cloudModel", DEFAULT_CLOUD_MODEL)
    }
  }

  @ReactMethod
  fun generateText(
    systemPrompt: String,
    userPrompt: String,
    mode: String,
    temperature: Double,
    maxOutputTokens: Int,
    promise: Promise
  ) {
    scope.launch {
      try {
        val inferenceMode = parseInferenceMode(mode)
        val model = buildModel(
          systemPrompt = systemPrompt,
          mode = inferenceMode,
          temperature = temperature.toFloat(),
          maxOutputTokens = maxOutputTokens,
          jsonOutput = false
        )
        val response = model.generateContent(userPrompt)
        val text = response.text ?: ""
        val source = response.inferenceSource.toString().lowercase()
        promise.resolve(buildResultMap(text, source))
      } catch (e: Exception) {
        Log.e(TAG, "generateText failed", e)
        promise.reject("FIREBASE_AI_ERROR", e.localizedMessage ?: "Hybrid text generation failed", e)
      }
    }
  }

  @ReactMethod
  fun generateTextStream(
    requestId: String,
    systemPrompt: String,
    userPrompt: String,
    mode: String,
    temperature: Double,
    maxOutputTokens: Int,
    promise: Promise
  ) {
    scope.launch {
      val fullText = StringBuilder()
      var source = "hybrid"
      try {
        val inferenceMode = parseInferenceMode(mode)
        val model = buildModel(
          systemPrompt = systemPrompt,
          mode = inferenceMode,
          temperature = temperature.toFloat(),
          maxOutputTokens = maxOutputTokens,
          jsonOutput = false
        )

        model.generateContentStream(userPrompt).collect { chunk ->
          source = chunk.inferenceSource.toString().lowercase()
          val piece = chunk.text
          if (!piece.isNullOrEmpty()) {
            fullText.append(piece)
            emitToken(requestId, piece)
          }
        }

        promise.resolve(buildResultMap(fullText.toString(), source))
      } catch (e: ResponseStoppedException) {
        if (fullText.isNotEmpty()) {
          Log.w(TAG, "Stream stopped early (${e.localizedMessage}), returning partial text")
          promise.resolve(buildResultMap(fullText.toString(), source))
        } else {
          Log.e(TAG, "generateTextStream stopped with empty output", e)
          promise.reject("FIREBASE_AI_STREAM_ERROR", e.localizedMessage ?: "Hybrid streaming stopped", e)
        }
      } catch (e: Exception) {
        Log.e(TAG, "generateTextStream failed", e)
        promise.reject("FIREBASE_AI_STREAM_ERROR", e.localizedMessage ?: "Hybrid streaming failed", e)
      }
    }
  }

  @ReactMethod
  fun generateJSON(
    systemPrompt: String,
    userPrompt: String,
    mode: String,
    temperature: Double,
    maxOutputTokens: Int,
    promise: Promise
  ) {
    scope.launch {
      try {
        val inferenceMode = parseInferenceMode(mode)
        val model = buildModel(
          systemPrompt = systemPrompt,
          mode = inferenceMode,
          temperature = temperature.toFloat(),
          maxOutputTokens = maxOutputTokens,
          jsonOutput = true
        )
        val response = model.generateContent(userPrompt)
        val text = response.text ?: "{}"
        val source = response.inferenceSource.toString().lowercase()
        promise.resolve(buildResultMap(text, source))
      } catch (e: Exception) {
        Log.e(TAG, "generateJSON failed", e)
        promise.reject("FIREBASE_AI_JSON_ERROR", e.localizedMessage ?: "Hybrid JSON generation failed", e)
      }
    }
  }

  @ReactMethod
  fun analyzeImage(
    systemPrompt: String,
    userPrompt: String,
    imageBase64: String,
    promise: Promise
  ) {
    scope.launch {
      try {
        val bytes = Base64.decode(imageBase64, Base64.DEFAULT)
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
          ?: throw IllegalArgumentException("Invalid image data")

        val model = buildModel(
          systemPrompt = systemPrompt,
          mode = InferenceMode.PREFER_IN_CLOUD,
          temperature = 0.4f,
          maxOutputTokens = 768,
          jsonOutput = true
        )

        val prompt = content {
          image(bitmap)
          text(userPrompt)
        }

        val response = model.generateContent(prompt)
        val text = response.text ?: "{}"
        val source = response.inferenceSource.toString().lowercase()
        promise.resolve(buildResultMap(text, source))
      } catch (e: Exception) {
        Log.e(TAG, "analyzeImage failed", e)
        promise.reject("FIREBASE_AI_VISION_ERROR", e.localizedMessage ?: "Image analysis failed", e)
      }
    }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for NativeEventEmitter
  }
}
