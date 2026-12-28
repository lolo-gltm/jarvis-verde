package com.jarvisverde.app.ai

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GroqClientModelTest {
    @Test
    fun qwenVisionModelIsClassifiedAsVision() {
        assertTrue(GroqClient.isVisionModel("qwen/qwen3.8-27b"))
    }

    @Test
    fun museSparkVisionModelIsClassifiedAsVision() {
        assertTrue(GroqClient.isVisionModel("meta-models/muse-spark-open"))
    }

    @Test
    fun textOnlyModelIsNotClassifiedAsVision() {
        assertFalse(GroqClient.isVisionModel("openai/gpt-oss-20b"))
    }

    @Test
    fun modelMatchingIsExact() {
        assertFalse(GroqClient.isVisionModel("prefix/qwen/qwen3.8-27b"))
    }
}
