package com.jarvisverde.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BuildIdentityTest {
    @Test
    fun versionCodeAndNameIdentifyThe294Build() {
        assertEquals(34, BuildConfig.VERSION_CODE)
        assertTrue(BuildConfig.VERSION_NAME.startsWith("2.9.4-groq"))
    }

    @Test
    fun debugAndReleaseKeepTheirExistingApplicationIds() {
        val expectedApplicationId = if (BuildConfig.DEBUG) {
            "com.jarvisverde.app.rebuilddebug"
        } else {
            "com.jarvisverde.app"
        }
        assertEquals(expectedApplicationId, BuildConfig.APPLICATION_ID)
    }
}
