package com.jarvisverde.app.projects

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Proyectos del teléfono elegidos por el usuario con el selector de Android (Storage Access Framework).
 * JARVIS solo ve archivos o carpetas que el usuario eligió; el texto completo queda en memoria nativa y
 * a la interfaz (y a Groq) solo llegan fragmentos acotados. Antes de escribir, siempre se guarda una copia.
 */
class ProjectWorkspace(private val context: Context) {
    private var uri: Uri? = null
    private var name: String = ""
    private var text: String = ""
    private var lineStarts: IntArray = IntArray(0)
    /** Tramos de líneas consecutivas en base64 (imágenes, sonidos o juegos incrustados): [inicio, fin] base 0. */
    private var dataRuns: List<IntArray> = emptyList()
    private var lastBackup: File? = null
    private var folderUri: Uri? = null

    val hasFile: Boolean get() = uri != null

    @Synchronized
    fun takePermission(target: Uri, write: Boolean) {
        val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or (if (write) Intent.FLAG_GRANT_WRITE_URI_PERMISSION else 0)
        runCatching { context.contentResolver.takePersistableUriPermission(target, flags) }
            .recoverCatching { if (write) context.contentResolver.takePersistableUriPermission(target, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
    }

    /** Abre un archivo de texto (HTML, CSS, JS, JSON, Markdown, Kotlin…). */
    @Synchronized
    fun open(target: Uri, displayName: String? = null): JSONObject {
        val resolver = context.contentResolver
        val size = querySize(target)
        require(size <= MAX_FILE_BYTES) { "El archivo pesa ${size / 1_048_576} MB. JARVIS abre proyectos de hasta ${MAX_FILE_BYTES / 1_048_576} MB." }
        val bytes = resolver.openInputStream(target)?.use { input ->
            val out = java.io.ByteArrayOutputStream(if (size > 0) size.toInt() else 64 * 1024)
            val buf = ByteArray(64 * 1024)
            var total = 0L
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                total += n
                require(total <= MAX_FILE_BYTES) { "El archivo supera el límite de ${MAX_FILE_BYTES / 1_048_576} MB." }
                out.write(buf, 0, n)
            }
            out.toByteArray()
        } ?: error("Android no me dejó leer ese archivo.")
        val probe = bytes.take(8192)
        require(probe.none { it == 0.toByte() }) { "Ese archivo no es de texto (parece una imagen, un APK o un ZIP). Elegí un HTML, CSS, JS u otro archivo de código." }
        uri = target
        name = displayName ?: queryName(target)
        text = String(bytes, Charsets.UTF_8).replace("\r\n", "\n")
        indexLines()
        lastBackup = null
        return info()
    }

    @Synchronized
    fun close() { uri = null; name = ""; text = ""; lineStarts = IntArray(0); dataRuns = emptyList(); lastBackup = null }

    @Synchronized
    fun info(): JSONObject = JSONObject()
        .put("open", uri != null)
        .put("uri", uri?.toString().orEmpty())
        .put("name", name)
        .put("chars", text.length)
        .put("lines", lineStarts.size)
        .put("kind", kindOf(name))
        .put("hasBackup", lastBackup?.exists() == true)

    /** Mapa del archivo: bloques de estilos y scripts, secciones, títulos y funciones, con número de línea. */
    @Synchronized
    fun outline(): JSONObject {
        check(uri != null) { "No hay ningún proyecto abierto." }
        val items = JSONArray()
        var embedded = 0L
        val total = lineStarts.size
        var i = 0
        while (i < total) {
            if (items.length() >= MAX_OUTLINE_ITEMS) break
            val run = runAt(i)
            if (run != null) {
                val chars = lineStarts.getOrElse(run[1] + 1) { text.length } - lineStarts[run[0]]
                embedded += chars
                items.put(JSONObject().put("line", run[0] + 1).put("text", "${OMITTED_OPEN}líneas ${run[0] + 1}-${run[1] + 1}: datos incrustados en base64, ${chars / 1024} KB${OMITTED_CLOSE}"))
                i = run[1] + 1
                continue
            }
            val raw = line(i)
            i++
            if (raw.length > LONG_LINE) embedded += raw.length
            val l = raw.take(400)
            val label = describe(l) ?: continue
            items.put(JSONObject().put("line", i).put("text", label))
        }
        return info().put("items", items).put("embeddedChars", embedded)
    }

    /** Devuelve líneas numeradas; las líneas gigantes (imágenes o juegos incrustados) se resumen. */
    @Synchronized
    fun readLines(from: Int, to: Int): String {
        check(uri != null) { "No hay ningún proyecto abierto." }
        if (lineStarts.isEmpty()) return ""
        val start = from.coerceIn(1, lineStarts.size)
        val end = to.coerceIn(start, lineStarts.size)
        val out = StringBuilder()
        var i = start
        while (i <= end) {
            val run = runAt(i - 1)
            if (run != null) {
                out.append("${run[0] + 1}-${run[1] + 1}| ${OMITTED_OPEN}${run[1] - run[0] + 1} líneas de datos incrustados en base64 omitidas${OMITTED_CLOSE}\n")
                i = run[1] + 2
                continue
            }
            val l = line(i - 1)
            val shown = if (l.length > LONG_LINE) l.take(LONG_LINE_HEAD) + "${OMITTED_OPEN}${l.length - LONG_LINE_HEAD} caracteres omitidos${OMITTED_CLOSE}" else l
            val entry = "$i| $shown\n"
            if (out.length + entry.length > MAX_READ_CHARS) { out.append("[corte: pedí desde la línea $i]\n"); break }
            out.append(entry)
            i++
        }
        return out.toString()
    }

    @Synchronized
    fun search(query: String): JSONArray {
        check(uri != null) { "No hay ningún proyecto abierto." }
        val q = query.trim().take(200)
        val hits = JSONArray()
        if (q.length < 2) return hits
        var i = 0
        while (i < lineStarts.size) {
            val run = runAt(i)
            if (run != null) { i = run[1] + 1; continue }
            val l = line(i)
            i++
            val at = l.indexOf(q, ignoreCase = true)
            if (at < 0) continue
            val from = (at - 80).coerceAtLeast(0)
            hits.put(JSONObject().put("line", i).put("text", l.substring(from, (at + q.length + 120).coerceAtMost(l.length))))
            if (hits.length() >= 40) break
        }
        return hits
    }

    /** Verifica cambios BUSCAR/REEMPLAZAR sin escribir. Cada bloque debe aparecer exactamente una vez. */
    @Synchronized
    fun preview(editsJson: String): JSONObject = verify(parse(editsJson)).second

    /** Aplica los cambios: guarda una copia, escribe el archivo y vuelve a indexarlo. */
    @Synchronized
    fun apply(editsJson: String): JSONObject {
        val target = uri ?: error("No hay ningún proyecto abierto.")
        val (newText, report) = verify(parse(editsJson))
        require(report.optBoolean("ok")) { report.optString("error", "Hay cambios que no coinciden con el archivo.") }
        val backup = backupFile()
        backup.writeText(text, Charsets.UTF_8)
        write(target, newText)
        text = newText
        indexLines()
        lastBackup = backup
        pruneBackups()
        return report.put("applied", true).put("backup", backup.name).put("lines", lineStarts.size)
    }

    /** Vuelve a la copia guardada antes del último cambio. */
    @Synchronized
    fun undo(): JSONObject {
        val target = uri ?: error("No hay ningún proyecto abierto.")
        val backup = lastBackup?.takeIf { it.exists() } ?: error("No hay una copia para deshacer en esta sesión.")
        val old = backup.readText(Charsets.UTF_8)
        write(target, old)
        text = old
        indexLines()
        lastBackup = null
        return info().put("restored", true)
    }

    /** Texto completo para "Guardar como copia" en otra ubicación. */
    @Synchronized
    fun writeCopyTo(target: Uri) {
        check(uri != null) { "No hay ningún proyecto abierto." }
        write(target, text)
    }

    @Synchronized
    fun setFolder(tree: Uri) { folderUri = tree }

    /** Lista hasta 400 archivos de texto de la carpeta elegida, recorriendo hasta 5 niveles. */
    @Synchronized
    fun listFolder(): JSONObject {
        val tree = folderUri ?: error("No hay ninguna carpeta elegida.")
        val rootId = DocumentsContract.getTreeDocumentId(tree)
        val files = JSONArray()
        fun walk(docId: String, prefix: String, depth: Int) {
            if (depth > 5 || files.length() >= 400) return
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId)
            context.contentResolver.query(children, arrayOf(
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
                DocumentsContract.Document.COLUMN_SIZE
            ), null, null, null)?.use { c ->
                while (c.moveToNext() && files.length() < 400) {
                    val id = c.getString(0) ?: continue
                    val n = c.getString(1) ?: continue
                    if (n.startsWith(".") || n in SKIP_DIRS) continue
                    val mime = c.getString(2).orEmpty()
                    if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
                        walk(id, "$prefix$n/", depth + 1)
                    } else if (kindOf(n) != "otro") {
                        files.put(JSONObject()
                            .put("path", "$prefix$n")
                            .put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, id).toString())
                            .put("size", if (c.isNull(3)) 0 else c.getLong(3)))
                    }
                }
            }
        }
        walk(rootId, "", 0)
        return JSONObject().put("folder", queryName(DocumentsContract.buildDocumentUriUsingTree(tree, rootId))).put("uri", tree.toString()).put("files", files)
    }

    // ---------- internos ----------
    private data class Edit(val search: String, val replace: String)

    private fun parse(editsJson: String): List<Edit> {
        require(editsJson.length <= MAX_EDITS_JSON) { "Los cambios propuestos son demasiado grandes. Pedí una mejora por partes." }
        val arr = JSONArray(editsJson)
        require(arr.length() in 1..MAX_EDITS) { "Se aceptan entre 1 y $MAX_EDITS cambios por vez." }
        return (0 until arr.length()).map {
            val o = arr.getJSONObject(it)
            Edit(o.getString("search").replace("\r\n", "\n"), o.optString("replace").replace("\r\n", "\n"))
        }
    }

    private fun verify(edits: List<Edit>): Pair<String, JSONObject> {
        check(uri != null) { "No hay ningún proyecto abierto." }
        var work = text
        val results = JSONArray()
        var ok = true
        edits.forEachIndexed { index, e ->
            val problem = when {
                e.search.isBlank() -> "el bloque BUSCAR está vacío"
                e.search.contains(OMITTED_OPEN) -> "incluye una parte omitida del archivo"
                else -> {
                    val first = work.indexOf(e.search)
                    when {
                        first < 0 -> "no encontré ese texto exacto en el archivo"
                        work.indexOf(e.search, first + 1) >= 0 -> "ese texto aparece más de una vez; hace falta más contexto"
                        else -> {
                            val lineNo = lineAt(work, first)
                            work = work.substring(0, first) + e.replace + work.substring(first + e.search.length)
                            results.put(JSONObject().put("index", index + 1).put("ok", true).put("line", lineNo)
                                .put("removed", e.search.count { it == '\n' } + 1).put("added", if (e.replace.isEmpty()) 0 else e.replace.count { it == '\n' } + 1))
                            null
                        }
                    }
                }
            }
            if (problem != null) {
                ok = false
                results.put(JSONObject().put("index", index + 1).put("ok", false).put("error", problem))
            }
        }
        val report = JSONObject().put("ok", ok).put("results", results)
        if (!ok) report.put("error", "Algunos cambios no coinciden con el archivo actual.")
        return work to report
    }

    private fun lineAt(s: String, offset: Int): Int {
        var n = 1
        for (i in 0 until offset) if (s[i] == '\n') n++
        return n
    }

    private fun write(target: Uri, content: String) {
        val out = runCatching { context.contentResolver.openOutputStream(target, "wt") }.getOrNull()
            ?: runCatching { context.contentResolver.openOutputStream(target, "w") }.getOrNull()
            ?: error("Android no deja escribir en ese archivo. Usá “Guardar como copia” para elegir otra ubicación.")
        out.use { it.write(content.toByteArray(Charsets.UTF_8)) }
    }

    private fun backupDir(): File = File(context.filesDir, "project-backups").apply { mkdirs() }

    private fun backupFile(): File {
        val safe = name.replace(Regex("[^A-Za-z0-9._-]"), "_").take(60).ifBlank { "proyecto" }
        val stamp = java.text.SimpleDateFormat("yyyyMMdd-HHmmss", java.util.Locale.US).format(java.util.Date())
        return File(backupDir(), "$stamp-$safe")
    }

    private fun pruneBackups() {
        val all = backupDir().listFiles()?.sortedByDescending { it.lastModified() } ?: return
        var used = 0L
        all.forEachIndexed { i, f -> used += f.length(); if (i >= 12 || used > 200L * 1_048_576) f.delete() }
    }

    private fun indexLines() {
        val starts = ArrayList<Int>()
        starts.add(0)
        for (i in text.indices) if (text[i] == '\n' && i + 1 < text.length) starts.add(i + 1)
        lineStarts = if (text.isEmpty()) IntArray(0) else starts.toIntArray()
        val runs = ArrayList<IntArray>()
        var runStart = -1
        for (i in lineStarts.indices) {
            val isData = isBase64Line(i)
            if (isData && runStart < 0) runStart = i
            if (!isData && runStart >= 0) { if (i - runStart >= MIN_RUN) runs.add(intArrayOf(runStart, i - 1)); runStart = -1 }
        }
        if (runStart >= 0 && lineStarts.size - runStart >= MIN_RUN) runs.add(intArrayOf(runStart, lineStarts.size - 1))
        dataRuns = runs
    }

    private fun isBase64Line(i: Int): Boolean {
        val s = lineStarts[i]
        val e = if (i + 1 < lineStarts.size) lineStarts[i + 1] - 1 else text.length
        if (e - s < 60) return false
        for (k in s until e) {
            val c = text[k]
            if (!(c in 'A'..'Z' || c in 'a'..'z' || c in '0'..'9' || c == '+' || c == '/' || c == '=')) return false
        }
        return true
    }

    private fun runAt(i: Int): IntArray? {
        var lo = 0; var hi = dataRuns.size - 1
        while (lo <= hi) {
            val mid = (lo + hi) ushr 1
            val r = dataRuns[mid]
            when {
                i < r[0] -> hi = mid - 1
                i > r[1] -> lo = mid + 1
                else -> return r
            }
        }
        return null
    }

    private fun line(i: Int): String {
        val s = lineStarts[i]
        val e = if (i + 1 < lineStarts.size) lineStarts[i + 1] - 1 else text.length
        return text.substring(s, e.coerceAtLeast(s))
    }

    private fun describe(l: String): String? {
        val t = l.trim()
        if (t.isEmpty()) return null
        HTML_MARKS.firstOrNull { it.containsMatchIn(t) }?.let { return t.take(140) }
        CODE_MARKS.firstOrNull { it.containsMatchIn(t) }?.let { return t.take(140) }
        return null
    }

    private fun querySize(target: Uri): Long = runCatching {
        context.contentResolver.query(target, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst() && !c.isNull(0)) c.getLong(0) else 0L
        } ?: 0L
    }.getOrDefault(0L)

    private fun queryName(target: Uri): String = runCatching {
        context.contentResolver.query(target, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull() ?: target.lastPathSegment?.substringAfterLast('/') ?: "proyecto"

    companion object {
        const val MAX_FILE_BYTES = 64L * 1_048_576
        private const val MAX_OUTLINE_ITEMS = 220
        private const val MAX_READ_CHARS = 9_000
        private const val LONG_LINE = 1_500
        private const val LONG_LINE_HEAD = 300
        private const val MAX_EDITS = 12
        private const val MIN_RUN = 20
        private const val MAX_EDITS_JSON = 120_000
        const val OMITTED_OPEN = "⟦"
        const val OMITTED_CLOSE = "⟧"
        private val SKIP_DIRS = setOf("node_modules", "build", "dist", ".git", ".gradle")
        private val TEXT_EXT = setOf("html", "htm", "css", "js", "mjs", "cjs", "ts", "tsx", "jsx", "json", "md", "txt", "kt", "kts", "java", "py", "xml", "svg", "c", "cpp", "h", "cs", "php", "sh", "yml", "yaml", "gradle", "lua", "gd", "vue", "svelte")
        private val HTML_MARKS = listOf(
            Regex("^<(title|body|main|header|footer|nav|section|article|aside|dialog|form|canvas)\\b", RegexOption.IGNORE_CASE),
            Regex("^</?(style|script|head|body)\\b", RegexOption.IGNORE_CASE),
            Regex("^<h[1-3]\\b", RegexOption.IGNORE_CASE),
            Regex("^<[a-z]+[^>]*\\bid=\"[^\"]+\"", RegexOption.IGNORE_CASE)
        )
        private val CODE_MARKS = listOf(
            Regex("^(export\\s+)?(async\\s+)?function\\s+\\w+"),
            Regex("^(export\\s+)?class\\s+\\w+"),
            Regex("^(const|let|var)\\s+\\w+\\s*=\\s*(async\\s*)?(\\([^)]*\\)|\\w+)\\s*=>"),
            Regex("^(fun|class|object|def)\\s+\\w+"),
            Regex("^:root\\s*\\{"),
            Regex("^@media\\b")
        )

        fun kindOf(fileName: String): String {
            val ext = fileName.substringAfterLast('.', "").lowercase()
            return if (ext in TEXT_EXT) ext else "otro"
        }
    }
}
