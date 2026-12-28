package com.jarvisverde.app.voice

/**
 * Splits long speech into Android TextToSpeech-safe utterances.
 * Chunks stay below engine per-utterance limits and are submitted in order by MotorTts.
 */
object SpeechTextChunker {
    const val MAX_CHUNK_CHARS = 3_200
    const val MAX_TOTAL_CHARS = 12_000

    data class SplitResult(
        val chunks: List<String>,
        val truncated: Boolean
    )

    fun split(
        text: String,
        maxChunkChars: Int = MAX_CHUNK_CHARS,
        maxTotalChars: Int = MAX_TOTAL_CHARS
    ): SplitResult {
        require(maxChunkChars in 16..4_000) { "El tamaño de cada fragmento debe estar entre 16 y 4.000 caracteres." }
        require(maxTotalChars >= maxChunkChars) { "El límite total no puede ser menor que el tamaño de fragmento." }

        val normalized = text.replace(Regex("\\s+"), " ").trim()
        if (normalized.isEmpty()) return SplitResult(emptyList(), truncated = false)

        val truncated = normalized.length > maxTotalChars
        val source = if (!truncated) {
            normalized
        } else {
            val capped = normalized.take(maxTotalChars)
            val safeBoundary = capped.lastIndexOf(' ')
            if (safeBoundary >= maxTotalChars - 200) capped.substring(0, safeBoundary).trimEnd()
            else capped.trimEnd()
        }
        if (source.isEmpty()) return SplitResult(emptyList(), truncated)

        val chunks = mutableListOf<String>()
        var offset = 0
        while (offset < source.length) {
            val remaining = source.substring(offset)
            if (remaining.length <= maxChunkChars) {
                val finalChunk = remaining.trim()
                if (finalChunk.isNotEmpty()) chunks += finalChunk
                break
            }

            val cut = chooseCut(remaining, maxChunkChars)
            val piece = remaining.substring(0, cut).trim()
            if (piece.isNotEmpty()) chunks += piece
            offset += cut
            while (offset < source.length && source[offset].isWhitespace()) offset++
        }

        if (truncated && chunks.isNotEmpty()) {
            val lastIndex = chunks.lastIndex
            val last = chunks[lastIndex]
            chunks[lastIndex] = if (last.length < maxChunkChars) "$last…" else last.take(maxChunkChars - 1) + "…"
        }
        return SplitResult(chunks, truncated)
    }

    private fun chooseCut(text: String, maxChars: Int): Int {
        val minimumUsefulCut = (maxChars * 0.55).toInt()
        val boundaries = listOf(". ", "! ", "? ", "; ", ": ", ", ")
        var bestCut = -1

        for (boundary in boundaries) {
            val searchFrom = (maxChars - boundary.length).coerceAtLeast(0)
            val index = text.lastIndexOf(boundary, searchFrom)
            if (index >= minimumUsefulCut) bestCut = maxOf(bestCut, index + boundary.length - 1)
        }
        if (bestCut >= minimumUsefulCut) return bestCut

        val wordBoundary = text.lastIndexOf(' ', maxChars - 1)
        return if (wordBoundary >= minimumUsefulCut) wordBoundary else maxChars
    }
}
