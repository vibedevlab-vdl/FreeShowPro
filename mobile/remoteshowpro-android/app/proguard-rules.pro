# RemoteShowPro (Vibe Dev Lab) ProGuard rules
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
