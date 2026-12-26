using System.Text.Json;
using Android.App;
using Android.Content;
using Android.Text;
using Android.Views;
using Android.Views.InputMethods;
using Android.Webkit;
using Android.Widget;
using AndroidX.Media3.Common;
using AndroidX.Media3.ExoPlayer;
using AndroidX.Media3.UI;
using Java.Interop;
using Microsoft.Maui.Handlers;
using AColor = Android.Graphics.Color;
using AWebView = Android.Webkit.WebView;

namespace IPTVFalcon.Maui.Platforms.Android;

public class TvHostHandler() : ViewHandler<TvHostView, TvHost>(ViewHandler.ViewMapper)
{
    protected override TvHost CreatePlatformView() => new(Context);
}

/// <summary>ExoPlayer debajo y WebView transparente encima.</summary>
public class TvHost : FrameLayout
{
    // Teclas del control remoto traducidas a los códigos que usa la app de Samsung.
    static readonly Dictionary<Keycode, int> Keys = new()
    {
        [Keycode.DpadLeft] = 37, [Keycode.DpadUp] = 38, [Keycode.DpadRight] = 39, [Keycode.DpadDown] = 40,
        [Keycode.DpadCenter] = 13, [Keycode.Enter] = 13, [Keycode.NumpadEnter] = 13, [Keycode.ButtonA] = 13,
        [Keycode.Back] = 10009, [Keycode.Escape] = 10009, [Keycode.ButtonB] = 10009,
        [Keycode.MediaPlay] = 415, [Keycode.MediaPause] = 19, [Keycode.MediaPlayPause] = 10252, [Keycode.MediaStop] = 413,
        [Keycode.MediaRewind] = 412, [Keycode.MediaFastForward] = 417,
        [Keycode.ChannelUp] = 427, [Keycode.ChannelDown] = 428, [Keycode.PageUp] = 427, [Keycode.PageDown] = 428,
        [Keycode.ProgYellow] = 405, [Keycode.ProgGreen] = 404, [Keycode.Menu] = 405,
    };

    readonly AWebView web;
    readonly PlayerView screen;
    readonly IExoPlayer player;
    readonly System.Timers.Timer clock = new(250);
    int session;          // ignora eventos de una reproducción anterior
    bool resumeOnStart;
    int last;             // último estado notificado

    public TvHost(Context context) : base(context)
    {
        SetBackgroundColor(AColor.Black);
        player = new ExoPlayerBuilder(context).Build()!;
        screen = new PlayerView(context) { Player = player, UseController = false, Visibility = ViewStates.Gone };
        AddView(screen, new LayoutParams(LayoutParams.MatchParent, LayoutParams.MatchParent));

        web = new AWebView(context);
        web.SetBackgroundColor(AColor.Transparent);
        var s = web.Settings!;
        s.JavaScriptEnabled = true;
        s.DomStorageEnabled = true;
        s.UseWideViewPort = true;           // la web está diseñada a 1920x1080
        s.LoadWithOverviewMode = true;
        s.TextZoom = 100;
        s.MediaPlaybackRequiresUserGesture = false;
        // La página es local y debe consultar el servidor Xtream del usuario (sin CORS).
        s.AllowFileAccess = true;
        s.AllowUniversalAccessFromFileURLs = true;
        s.MixedContentMode = MixedContentHandling.AlwaysAllow;
        web.SetWebViewClient(new LocalOnly(this));
        web.SetWebChromeClient(new WebChromeClient());
        web.AddJavascriptInterface(new Bridge(this), "Android");
        AddView(web, new LayoutParams(LayoutParams.MatchParent, LayoutParams.MatchParent));
        web.LoadUrl("file:///android_asset/web/index.html");
        web.RequestFocus();

        clock.Elapsed += (_, _) => Post(Poll);
        MainActivity.Host = this;
    }

    // La web es 16:9: en pantallas de otra proporción se centra con franjas negras, sin recortar.
    protected override void OnSizeChanged(int w, int h, int oldw, int oldh)
    {
        base.OnSizeChanged(w, h, oldw, oldh);
        var width = Math.Min(w, h * 16 / 9);
        var height = width * 9 / 16;
        Post(() =>
        {
            foreach (var child in new global::Android.Views.View[] { screen, web })
                child.LayoutParameters = new LayoutParams(width, height, GravityFlags.Center);
        });
    }

    public bool OnKey(KeyEvent e)
    {
        int code;
        if (e.KeyCode >= Keycode.Num0 && e.KeyCode <= Keycode.Num9) code = 48 + (e.KeyCode - Keycode.Num0);
        else if (!Keys.TryGetValue(e.KeyCode, out code)) return false;
        // Con un campo de texto y teclado físico, los números se escriben solos.
        var typing = web.OnCheckIsTextEditor();
        if (typing && code is >= 48 and <= 57) return false;
        if (e.Action == KeyEventActions.Down) Js($"window.__tv&&__tv.key({code})");
        return true;
    }

    public void Suspend()
    {
        resumeOnStart = player.PlayWhenReady && screen.Visibility == ViewStates.Visible;
        player.Pause();
    }

    public void Resume()
    {
        if (resumeOnStart) player.Play();
        resumeOnStart = false;
    }

    // En Fire TV el teclado no se abre para los campos de la web: al escribir se muestra
    // solo un campo nativo arriba, por encima del teclado. "Listo" acepta y Volver cancela.
    Dialog? editor;

    void Edit(string label, string value, bool secret)
    {
        if (editor?.IsShowing == true) return;
        var context = Platform.CurrentActivity ?? Context!;
        var input = new EditText(context) { Text = value, Hint = label, TextSize = 20 };
        input.SetSingleLine(true);
        // La contraseña usa el mismo tipo que los demás campos para que el teclado del TV se abra igual; solo se ocultan los caracteres.
        input.InputType = InputTypes.ClassText | InputTypes.TextFlagNoSuggestions | InputTypes.TextVariationUri;
        if (secret) input.TransformationMethod = global::Android.Text.Method.PasswordTransformationMethod.Instance;
        input.ImeOptions = (ImeAction)((int)ImeAction.Done | (int)ImeFlags.NoExtractUi);
        input.SetSelection(input.Text?.Length ?? 0);
        input.SetTextColor(AColor.White);
        input.SetHintTextColor(AColor.Gray);
        input.SetBackgroundColor(AColor.Transparent);
        input.SetPadding(32, 24, 32, 24);

        string? result = null;
        var dialog = new Dialog(context);
        dialog.RequestWindowFeature((int)WindowFeatures.NoTitle);
        var row = new LinearLayout(context) { Orientation = global::Android.Widget.Orientation.Horizontal };
        row.SetBackgroundColor(AColor.Rgb(28, 28, 31));
        row.SetGravity(GravityFlags.CenterVertical);
        row.AddView(input, new LinearLayout.LayoutParams(0, LayoutParams.WrapContent, 1));
        if (secret) row.AddView(Eye(context, input));
        dialog.SetContentView(row);
        void Accept()
        {
            result = input.Text ?? "";
            dialog.Dismiss();
        }
        void ShowKeyboard()
        {
            if (!dialog.IsShowing) return;
            input.RequestFocus();
            (context.GetSystemService(Context.InputMethodService) as InputMethodManager)?.ShowSoftInput(input, ShowFlags.Implicit);
        }
        // "Listo" del teclado o la tecla Enter.
        input.EditorAction += (_, e) =>
        {
            e.Handled = e.ActionId is ImeAction.Done or ImeAction.Next or ImeAction.Go
                || e.Event is { Action: KeyEventActions.Down, KeyCode: Keycode.Enter or Keycode.NumpadEnter };
            if (e.Handled) Accept();
        };
        // OK con el teclado cerrado: si aún no se escribió nada lo vuelve a abrir; si ya hay texto nuevo, acepta.
        input.KeyPress += (_, e) =>
        {
            e.Handled = e.KeyCode == Keycode.DpadCenter;
            if (!e.Handled || e.Event?.Action != KeyEventActions.Up) return;
            if ((input.Text ?? "") == value) ShowKeyboard();
            else Accept();
        };
        input.Click += (_, _) => ShowKeyboard();
        dialog.DismissEvent += (_, _) =>
        {
            web.RequestFocus();
            // La respuesta se entrega cuando la web ya recuperó el foco.
            PostDelayed(() => Js($"window.__tv&&__tv.edited({JsonSerializer.Serialize(result)})"), 250);
        };

        var window = dialog.Window!;
        window.SetGravity(GravityFlags.Top);
        window.SetSoftInputMode(SoftInput.StateAlwaysVisible);
        editor = dialog;
        dialog.Show();
        window.SetLayout(LayoutParams.MatchParent, LayoutParams.WrapContent);
        input.RequestFocus();
        // En TV la ventana puede tardar en tomar el foco: se insiste.
        foreach (var delay in new[] { 200, 600, 1200 }) input.PostDelayed(ShowKeyboard, delay);
    }

    // Ojo para mostrar u ocultar la contraseña. Con control remoto: Atrás cierra el teclado, Derecha y OK.
    static global::Android.Widget.ImageButton Eye(Context context, EditText input)
    {
        var eye = new global::Android.Widget.ImageButton(context) { ContentDescription = "Mostrar contraseña" };
        eye.SetImageResource(Resource.Drawable.ic_eye);
        eye.SetBackgroundColor(AColor.Transparent);
        eye.SetPadding(32, 24, 32, 24);
        eye.FocusChange += (_, e) => eye.SetBackgroundColor(e.HasFocus ? AColor.Rgb(61, 139, 255) : AColor.Transparent);
        var shown = false;
        eye.Click += (_, _) =>
        {
            shown = !shown;
            input.TransformationMethod = shown ? null : global::Android.Text.Method.PasswordTransformationMethod.Instance;
            input.SetSelection(input.Text?.Length ?? 0);
            eye.SetImageResource(shown ? Resource.Drawable.ic_eye_off : Resource.Drawable.ic_eye);
            eye.ContentDescription = shown ? "Ocultar contraseña" : "Mostrar contraseña";
        };
        return eye;
    }

    // Sin el foco del sistema la web no resalta el campo seleccionado.
    protected override void OnAttachedToWindow()
    {
        base.OnAttachedToWindow();
        Post(() => web.RequestFocus());
    }

    void Js(string code) => web.EvaluateJavascript(code, null);
    void Emit(string name, string arg = "null") => Js($"window.__av&&__av.emit('{name}',{session},{arg})");

    void Open(string url, int id)
    {
        session = id;
        last = 1;
        player.Stop();               // borra el error de la reproducción anterior
        screen.Visibility = ViewStates.Visible;
        player.SetMediaItem(MediaItem.FromUri(url)!);
        player.TrackSelectionParameters = player.TrackSelectionParameters!.BuildUpon()!.SetTrackTypeDisabled(C.TrackTypeText, true)!.Build()!;
        player.PlayWhenReady = false;
        player.Prepare();
        clock.Start();
    }

    void Close()
    {
        clock.Stop();
        session = 0;
        player.Stop();
        player.ClearMediaItems();
        screen.Visibility = ViewStates.Gone;
    }

    long Duration => player.Duration > 0 ? player.Duration : 0;   // C.TimeUnset es negativo

    // El estado se consulta: el enlace .NET de Player.Listener falla con sus métodos por defecto.
    void Poll()
    {
        if (session == 0) return;
        var state = player.PlayerError is null ? player.PlaybackState : -1;
        if (state == 3) PushState();
        if (state == last) return;
        last = state;
        if (state == -1) Emit("error");
        else if (state == 2) Emit("buffering");     // STATE_BUFFERING
        else if (state == 3) Emit("ready");
        else if (state == 4) Emit("end");
    }

    void PushState()
    {
        if (session == 0) return;
        var text = false;
        foreach (Tracks.Group g in player.CurrentTracks!.Groups!)
            if (g.Type == C.TrackTypeText) text = true;
        var state = JsonSerializer.Serialize(new
        {
            t = player.CurrentPosition, d = Duration,
            w = player.VideoSize!.Width, h = player.VideoSize.Height,
            audio = player.AudioFormat?.SampleMimeType ?? "", text
        });
        Emit("state", state);
    }

    public void Refocus()
    {
        web.RequestFocus();
        Js("window.__tv&&__tv.refocus()");
    }

    class LocalOnly(TvHost host) : WebViewClient
    {
        public override void OnPageFinished(AWebView? view, string? url) => host.PostDelayed(host.Refocus, 400);

        // El WebView solo muestra la app: ninguna navegación hacia fuera.
        public override bool ShouldOverrideUrlLoading(AWebView? view, IWebResourceRequest? request) =>
            request?.Url?.ToString()?.StartsWith("file:///android_asset/") != true;
    }

    class Bridge(TvHost host) : Java.Lang.Object
    {
        void Ui(Action a) => host.Post(a);

        [JavascriptInterface, Export("open")] public void Open(string url, int id) => Ui(() => host.Open(url, id));
        [JavascriptInterface, Export("play")] public void Play() => Ui(host.player.Play);
        [JavascriptInterface, Export("pause")] public void Pause() => Ui(host.player.Pause);
        [JavascriptInterface, Export("close")] public void Close() => Ui(host.Close);
        [JavascriptInterface, Export("seek")] public void Seek(double ms) => Ui(() =>
        {
            var max = host.Duration > 0 ? host.Duration : long.MaxValue;
            host.player.SeekTo(Math.Clamp((long)ms, 0, max));
            host.PushState();
        });
        [JavascriptInterface, Export("subtitles")] public void Subtitles(bool on) => Ui(() =>
            host.player.TrackSelectionParameters = host.player.TrackSelectionParameters!.BuildUpon()!.SetTrackTypeDisabled(C.TrackTypeText, !on)!.Build()!);
        [JavascriptInterface, Export("keepScreenOn")] public void KeepScreenOn(bool on) => Ui(() => host.KeepScreenOn = on);
        [JavascriptInterface, Export("edit")] public void Edit(string label, string value, bool secret) => Ui(() => host.Edit(label, value, secret));
        [JavascriptInterface, Export("exit")] public void Exit() => Ui(() => Platform.CurrentActivity?.FinishAndRemoveTask());

        // Cuentas: cifradas con el Keystore de Android (equivale al KeyManager de Tizen).
        [JavascriptInterface, Export("secureGet")] public string SecureGet(string name) =>
            SecureStorage.Default.GetAsync(name).GetAwaiter().GetResult() ?? "";
        [JavascriptInterface, Export("secureSet")] public bool SecureSet(string name, string value)
        {
            try { SecureStorage.Default.SetAsync(name, value).GetAwaiter().GetResult(); return true; }
            catch { return false; }
        }
        [JavascriptInterface, Export("secureRemove")] public void SecureRemove(string name) => SecureStorage.Default.Remove(name);
    }
}
