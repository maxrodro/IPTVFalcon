namespace IPTVFalcon.Maui;

public static class MauiProgram
{
    public static MauiApp CreateMauiApp()
    {
        var builder = MauiApp.CreateBuilder();
        builder
            .UseMauiApp<App>()
            .ConfigureMauiHandlers(h => h.AddHandler<TvHostView, Platforms.Android.TvHostHandler>());
        return builder.Build();
    }
}
