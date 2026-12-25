package com.jarvisverde.app.weather

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** Clima de Open-Meteo (sin clave). Solo sale el nombre de ciudad escrito por el usuario. */
object WeatherClient {
    private fun get(url: String): JSONObject {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 8000
        c.readTimeout = 8000
        return try {
            require(c.responseCode == 200) { "El servicio del clima no respondió." }
            JSONObject(c.inputStream.bufferedReader().use { it.readText() })
        } finally {
            c.disconnect()
        }
    }

    fun summary(city: String): String {
        val name = URLEncoder.encode(city.trim().take(60), "UTF-8")
        val place = get("https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=$name")
            .optJSONArray("results")?.optJSONObject(0) ?: error("No encontré esa ciudad.")
        val data = get("https://api.open-meteo.com/v1/forecast?latitude=${place.getDouble("latitude")}" +
            "&longitude=${place.getDouble("longitude")}&current=temperature_2m" +
            "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1")
        val day = data.getJSONObject("daily")
        fun first(key: String) = day.getJSONArray(key).optInt(0)
        return "Clima en ${place.getString("name")}: ${data.getJSONObject("current").optInt("temperature_2m")} grados ahora, " +
            "máxima ${first("temperature_2m_max")}, mínima ${first("temperature_2m_min")}, " +
            "probabilidad de lluvia ${first("precipitation_probability_max")} por ciento."
    }
}
