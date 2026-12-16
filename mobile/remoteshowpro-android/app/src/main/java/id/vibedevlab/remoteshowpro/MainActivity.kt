package id.vibedevlab.remoteshowpro

import android.annotation.SuppressLint
import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import java.util.ArrayDeque

class MainActivity : AppCompatActivity() {

    private data class DiscoveredServer(
        val serviceName: String,
        val displayTitle: String,
        val modeLabel: String,
        val host: String,
        val port: Int
    )

    private enum class CompanionMode(val label: String, val port: Int) {
        REMOTE("RemoteShowPro", 5510),
        STAGE("StageShow", 5511),
        CONTROL("ControlShow", 5512),
        OUTPUT("OutputShow", 5513)
    }

    private lateinit var launcherContainer: ScrollView
    private lateinit var webViewContainer: FrameLayout
    private lateinit var webView: WebView
    private lateinit var webProgress: ProgressBar
    private lateinit var errorOverlay: LinearLayout
    private lateinit var tvErrorMessage: TextView
    private lateinit var tvDiscoveryStatus: TextView
    private lateinit var tvDiscoveryEmpty: TextView
    private lateinit var discoveredListContainer: LinearLayout
    private lateinit var etHost: EditText
    private lateinit var etPort: EditText
    private lateinit var tvInputError: TextView

    private lateinit var modeRemote: LinearLayout
    private lateinit var modeStage: LinearLayout
    private lateinit var modeControl: LinearLayout
    private lateinit var modeOutput: LinearLayout

    private var nsdManager: NsdManager? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null
    private var multicastLock: WifiManager.MulticastLock? = null
    private var isDiscovering = false

    private val resolveQueue = ArrayDeque<NsdServiceInfo>()
    private var isResolving = false
    private val discoveredServers = LinkedHashMap<String, DiscoveredServer>()

    private var activeUrl: String? = null
    private var selectedMode: CompanionMode = CompanionMode.REMOTE

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Keep the display awake during live church/concert production sessions.
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_main)

        bindViews()
        setupVersionBadge()
        setupModeSelectors()
        setupManualControls()
        setupWebView()
        setupBackNavigation()
        restoreSavedConnection()

        nsdManager = getSystemService(Context.NSD_SERVICE) as? NsdManager
    }

    override fun onResume() {
        super.onResume()
        if (launcherContainer.visibility == View.VISIBLE) {
            startLanDiscovery()
        }
    }

    override fun onPause() {
        super.onPause()
        stopLanDiscovery()
    }

    override fun onDestroy() {
        stopLanDiscovery()
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }

    private fun bindViews() {
        launcherContainer = findViewById(R.id.launcherContainer)
        webViewContainer = findViewById(R.id.webViewContainer)
        webView = findViewById(R.id.webView)
        webProgress = findViewById(R.id.webProgress)
        errorOverlay = findViewById(R.id.errorOverlay)
        tvErrorMessage = findViewById(R.id.tvErrorMessage)
        tvDiscoveryStatus = findViewById(R.id.tvDiscoveryStatus)
        tvDiscoveryEmpty = findViewById(R.id.tvDiscoveryEmpty)
        discoveredListContainer = findViewById(R.id.discoveredListContainer)
        etHost = findViewById(R.id.etHost)
        etPort = findViewById(R.id.etPort)
        tvInputError = findViewById(R.id.tvInputError)

        modeRemote = findViewById(R.id.modeRemote)
        modeStage = findViewById(R.id.modeStage)
        modeControl = findViewById(R.id.modeControl)
        modeOutput = findViewById(R.id.modeOutput)

        findViewById<TextView>(R.id.btnRescan).setOnClickListener {
            restartLanDiscovery()
        }
        findViewById<TextView>(R.id.btnQuickReconnect).setOnClickListener {
            reconnectActiveUrl()
        }
        findViewById<TextView>(R.id.btnQuickServers).setOnClickListener {
            showLauncherScreen()
        }
        findViewById<TextView>(R.id.btnErrorReconnect).setOnClickListener {
            reconnectActiveUrl()
        }
        findViewById<TextView>(R.id.btnErrorServers).setOnClickListener {
            showLauncherScreen()
        }
    }

    private fun setupVersionBadge() {
        val badge = findViewById<TextView>(R.id.tvVersionBadge)
        badge.text = "v${BuildConfig.VERSION_NAME}"
    }

    private fun setupModeSelectors() {
        modeRemote.setOnClickListener { selectMode(CompanionMode.REMOTE, updatePortField = true) }
        modeStage.setOnClickListener { selectMode(CompanionMode.STAGE, updatePortField = true) }
        modeControl.setOnClickListener { selectMode(CompanionMode.CONTROL, updatePortField = true) }
        modeOutput.setOnClickListener { selectMode(CompanionMode.OUTPUT, updatePortField = true) }
        selectMode(CompanionMode.REMOTE, updatePortField = false)
    }

    private fun selectMode(mode: CompanionMode, updatePortField: Boolean) {
        selectedMode = mode
        modeRemote.isSelected = mode == CompanionMode.REMOTE
        modeStage.isSelected = mode == CompanionMode.STAGE
        modeControl.isSelected = mode == CompanionMode.CONTROL
        modeOutput.isSelected = mode == CompanionMode.OUTPUT
        if (updatePortField) {
            etPort.setText(mode.port.toString())
        }
    }

    private fun setupManualControls() {
        val connectAction = {
            tvInputError.visibility = View.GONE
            val rawHost = etHost.text.toString().trim()
            val cleanHost = sanitizeHost(rawHost)
            val port = etPort.text.toString().trim().toIntOrNull()

            when {
                cleanHost.isEmpty() -> {
                    tvInputError.text = getString(R.string.error_invalid_host)
                    tvInputError.visibility = View.VISIBLE
                }
                port == null || port !in 1..65535 -> {
                    tvInputError.text = getString(R.string.error_invalid_port)
                    tvInputError.visibility = View.VISIBLE
                }
                else -> {
                    connectToServer(cleanHost, port)
                }
            }
        }

        findViewById<TextView>(R.id.btnConnect).setOnClickListener { connectAction() }
        etPort.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                connectAction()
                true
            } else {
                false
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView.setBackgroundColor(getColor(R.color.studio_bg))
        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            useWideViewPort = true
            loadWithOverviewMode = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                webProgress.progress = newProgress
                webProgress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                errorOverlay.visibility = View.GONE
                webProgress.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                webProgress.visibility = View.GONE
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    val detail = error?.description?.toString()?.takeIf { it.isNotBlank() }
                    val target = activeUrl ?: ""
                    tvErrorMessage.text = if (detail != null) {
                        "${getString(R.string.error_default)}\n\n$target ($detail)"
                    } else {
                        "${getString(R.string.error_default)}\n\n$target"
                    }
                    errorOverlay.visibility = View.VISIBLE
                }
            }
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webViewContainer.visibility == View.VISIBLE) {
                    if (errorOverlay.visibility == View.VISIBLE) {
                        showLauncherScreen()
                    } else if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        showLauncherScreen()
                    }
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    private fun restoreSavedConnection() {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val savedHost = prefs.getString(KEY_LAST_HOST, "") ?: ""
        val savedPort = prefs.getInt(KEY_LAST_PORT, CompanionMode.REMOTE.port)
        val savedModeName = prefs.getString(KEY_LAST_MODE, CompanionMode.REMOTE.name)

        if (savedHost.isNotBlank()) {
            etHost.setText(savedHost)
        }
        etPort.setText(savedPort.toString())

        val mode = CompanionMode.entries.firstOrNull { it.name == savedModeName }
            ?: CompanionMode.entries.firstOrNull { it.port == savedPort }
            ?: CompanionMode.REMOTE
        selectMode(mode, updatePortField = false)
    }

    private fun saveConnection(host: String, port: Int) {
        val mode = CompanionMode.entries.firstOrNull { it.port == port } ?: selectedMode
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_LAST_HOST, host)
            .putInt(KEY_LAST_PORT, port)
            .putString(KEY_LAST_MODE, mode.name)
            .apply()
    }

    private fun connectToServer(host: String, port: Int) {
        saveConnection(host, port)
        val url = "http://$host:$port"
        activeUrl = url

        stopLanDiscovery()
        launcherContainer.visibility = View.GONE
        errorOverlay.visibility = View.GONE
        webViewContainer.visibility = View.VISIBLE
        webView.loadUrl(url)
    }

    private fun reconnectActiveUrl() {
        val url = activeUrl ?: return
        errorOverlay.visibility = View.GONE
        webProgress.visibility = View.VISIBLE
        webView.stopLoading()
        webView.loadUrl(url)
    }

    private fun showLauncherScreen() {
        webView.stopLoading()
        errorOverlay.visibility = View.GONE
        webViewContainer.visibility = View.GONE
        launcherContainer.visibility = View.VISIBLE
        startLanDiscovery()
    }

    private fun sanitizeHost(input: String): String {
        return input
            .removePrefix("http://")
            .removePrefix("https://")
            .substringBefore("/")
            .substringBefore(":")
            .trim()
    }

    // --- LAN mDNS / NSD Discovery (_freeshow._udp.) ---

    private fun restartLanDiscovery() {
        stopLanDiscovery()
        discoveredServers.clear()
        resolveQueue.clear()
        isResolving = false
        renderDiscoveredServers()
        startLanDiscovery()
    }

    private fun startLanDiscovery() {
        if (isDiscovering) return
        val manager = nsdManager ?: return

        acquireMulticastLock()
        tvDiscoveryStatus.text = getString(R.string.discovery_scanning)

        val listener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(regType: String) {
                isDiscovering = true
            }

            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                if (!serviceInfo.serviceType.contains("freeshow", ignoreCase = true)) return
                runOnUiThread {
                    resolveQueue.addLast(serviceInfo)
                    processNextResolve()
                }
            }

            override fun onServiceLost(serviceInfo: NsdServiceInfo) {
                runOnUiThread {
                    if (discoveredServers.remove(serviceInfo.serviceName) != null) {
                        renderDiscoveredServers()
                    }
                }
            }

            override fun onDiscoveryStopped(serviceType: String) {
                isDiscovering = false
            }

            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                isDiscovering = false
                runOnUiThread {
                    tvDiscoveryStatus.text = getString(R.string.discovery_empty)
                }
            }

            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {
                isDiscovering = false
            }
        }

        discoveryListener = listener
        try {
            manager.discoverServices(FREESHOW_NSD_SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener)
        } catch (_: Exception) {
            isDiscovering = false
            releaseMulticastLock()
        }
    }

    private fun stopLanDiscovery() {
        val manager = nsdManager
        val listener = discoveryListener
        if (manager != null && listener != null && isDiscovering) {
            try {
                manager.stopServiceDiscovery(listener)
            } catch (_: Exception) {
                // Ignore if already stopped by Android NSD service.
            }
        }
        discoveryListener = null
        isDiscovering = false
        resolveQueue.clear()
        isResolving = false
        releaseMulticastLock()
    }

    @Suppress("DEPRECATION")
    private fun processNextResolve() {
        if (isResolving || resolveQueue.isEmpty()) return
        val manager = nsdManager ?: return
        val next = resolveQueue.removeFirst()
        isResolving = true

        try {
            manager.resolveService(next, object : NsdManager.ResolveListener {
                override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                    runOnUiThread {
                        isResolving = false
                        processNextResolve()
                    }
                }

                override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
                    val txtIp = serviceInfo.attributes["ip"]
                        ?.let { bytes -> String(bytes, Charsets.UTF_8).trim() }
                        ?.takeIf { it.isNotEmpty() && it != "localhost" }
                    val resolvedHost = txtIp ?: serviceInfo.host?.hostAddress ?: ""
                    val resolvedPort = serviceInfo.port

                    runOnUiThread {
                        if (resolvedHost.isNotBlank() && resolvedPort in 1..65535) {
                            val server = buildDiscoveredServer(
                                serviceName = serviceInfo.serviceName,
                                host = resolvedHost,
                                port = resolvedPort
                            )
                            discoveredServers[serviceInfo.serviceName] = server
                            renderDiscoveredServers()
                        }
                        isResolving = false
                        processNextResolve()
                    }
                }
            })
        } catch (_: Exception) {
            isResolving = false
            processNextResolve()
        }
    }

    private fun buildDiscoveredServer(serviceName: String, host: String, port: Int): DiscoveredServer {
        val upper = serviceName.uppercase()
        val (title, modeLabel) = when {
            upper.contains("REMOTE") || port == 5510 -> "FreeShowPro Remote" to "REMOTE"
            upper.contains("STAGE") || port == 5511 -> "FreeShowPro Stage" to "STAGE"
            upper.contains("CONTROL") || port == 5512 -> "FreeShowPro Control" to "CONTROL"
            upper.contains("OUTPUT") || port == 5513 -> "FreeShowPro Output" to "OUTPUT"
            else -> serviceName to "LAN"
        }
        return DiscoveredServer(
            serviceName = serviceName,
            displayTitle = title,
            modeLabel = modeLabel,
            host = host,
            port = port
        )
    }

    private fun renderDiscoveredServers() {
        discoveredListContainer.removeAllViews()
        val servers = discoveredServers.values.sortedWith(
            compareBy<DiscoveredServer> {
                when (it.modeLabel) {
                    "REMOTE" -> 0
                    "STAGE" -> 1
                    "CONTROL" -> 2
                    "OUTPUT" -> 3
                    else -> 4
                }
            }.thenBy { it.host }
        )

        if (servers.isEmpty()) {
            tvDiscoveryEmpty.visibility = View.VISIBLE
            tvDiscoveryStatus.text = getString(R.string.discovery_scanning)
            return
        }

        tvDiscoveryEmpty.visibility = View.GONE
        tvDiscoveryStatus.text = getString(R.string.discovery_found_fmt, servers.size)

        val inflater = LayoutInflater.from(this)
        for (server in servers) {
            val row = inflater.inflate(R.layout.item_discovered_server, discoveredListContainer, false)
            row.findViewById<TextView>(R.id.tvServerTitle).text = server.displayTitle
            row.findViewById<TextView>(R.id.tvServerAddress).text = "${server.host}:${server.port}"
            row.findViewById<TextView>(R.id.tvServerBadge).text = server.modeLabel
            row.setOnClickListener {
                etHost.setText(server.host)
                etPort.setText(server.port.toString())
                CompanionMode.entries.firstOrNull { it.port == server.port }?.let {
                    selectMode(it, updatePortField = false)
                }
                connectToServer(server.host, server.port)
            }
            discoveredListContainer.addView(row)
        }
    }

    private fun acquireMulticastLock() {
        try {
            if (multicastLock == null) {
                val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                multicastLock = wifi?.createMulticastLock("remoteshowpro-mdns")?.apply {
                    setReferenceCounted(false)
                }
            }
            if (multicastLock?.isHeld == false) {
                multicastLock?.acquire()
            }
        } catch (_: Exception) {
            // Non-fatal: NSD may still work without explicit multicast lock on many devices.
        }
    }

    private fun releaseMulticastLock() {
        try {
            if (multicastLock?.isHeld == true) {
                multicastLock?.release()
            }
        } catch (_: Exception) {
            // Ignore release errors.
        }
    }

    companion object {
        private const val FREESHOW_NSD_SERVICE_TYPE = "_freeshow._udp."
        private const val PREFS_NAME = "remoteshowpro_prefs"
        private const val KEY_LAST_HOST = "last_host"
        private const val KEY_LAST_PORT = "last_port"
        private const val KEY_LAST_MODE = "last_mode"
    }
}
