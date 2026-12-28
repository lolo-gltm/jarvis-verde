package com.jarvisverde.app.voice

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechTextChunkerTest {
    @Test
    fun splitsLongTextIntoSafeChunksAndPreservesWords() {
        val sentence = "Primera oración con una respuesta clara. Segunda oración con otro detalle importante. "
        val text = sentence.repeat(70).trim()

        val result = SpeechTextChunker.split(text)

        assertTrue(result.chunks.size > 1)
        assertTrue(result.chunks.all { it.length <= SpeechTextChunker.MAX_CHUNK_CHARS })
        assertFalse(result.truncated)
        assertEquals(text, result.chunks.joinToString(" "))
    }

    @Test
    fun prefersSentenceBoundariesWhenThereIsEnoughRoom() {
        val text = "Primera oración. Segunda oración. Tercera oración. Cuarta oración."
        val result = SpeechTextChunker.split(text, maxChunkChars = 40, maxTotalChars = 256)

        assertTrue(result.chunks.size > 1)
        assertTrue(result.chunks.first().endsWith("."))
        assertEquals(text, result.chunks.joinToString(" "))
    }

    @Test
    fun capsExtremelyLongResponsesAndMarksTheLastChunk() {
        val text = "respuesta larga ".repeat(1_000)
        val result = SpeechTextChunker.split(text, maxChunkChars = 120, maxTotalChars = 480)

        assertTrue(result.truncated)
        assertTrue(result.chunks.isNotEmpty())
        assertTrue(result.chunks.all { it.length <= 120 })
        assertTrue(result.chunks.last().endsWith("…"))
    }

    @Test
    fun blankTextProducesNoUtterances() {
        val result = SpeechTextChunker.split("   \n  ")

        assertTrue(result.chunks.isEmpty())
        assertFalse(result.truncated)
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsUnsafeChunkSizes() {
        SpeechTextChunker.split("texto", maxChunkChars = 5, maxTotalChars = 100)
    }
}
