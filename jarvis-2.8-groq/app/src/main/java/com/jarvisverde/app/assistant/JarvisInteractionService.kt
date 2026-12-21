package com.jarvisverde.app.assistant

import android.service.voice.VoiceInteractionService

/**
 * Hace que JARVIS aparezca en Ajustes > Apps > Apps predeterminadas > App de asistente digital.
 * Al elegirlo, mantener presionado el botón de encendido abre JARVIS en lugar de Gemini.
 */
class JarvisInteractionService : VoiceInteractionService()
