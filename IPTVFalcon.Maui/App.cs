namespace IPTVFalcon.Maui;

public class App : Application
{
    protected override Window CreateWindow(IActivationState? activationState) =>
        new(new ContentPage { BackgroundColor = Colors.Black, SafeAreaEdges = SafeAreaEdges.None, Content = new TvHostView() });
}
