package com.alpinetracker.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class HealthConnectPluginTest {

    private lateinit var plugin: HealthConnectPlugin

    @Before
    fun setUp() {
        plugin = HealthConnectPlugin()
    }

    @Test
    fun testPluginInstance() {
        assertNotNull(plugin)
    }

    @Test
    fun testContext() {
        val appContext = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals("com.alpinetracker.app", appContext.packageName)
    }
}
