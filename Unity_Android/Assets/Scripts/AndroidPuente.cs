using System.Runtime.InteropServices;
using UnityEngine;

/// <summary>
/// Lo que Angular le pasa a Unity al arrancar (window.visorConfig, en JSON).
/// Debe coincidir con la interfaz ConfigVisor de unity-puente.ts.
/// </summary>
[System.Serializable]
public class ConfigVisor
{
    public string modelo = "Cubo";
    public string color = "#4FC3F7";
    public bool autoRotar = true;
    // Escena que se abre: vacío = el visor de modelos; "Entrenador" = el avatar de la estación de ejercicio.
    public string escena = "";
}

/// <summary>
/// Puente entre Unity y la página que lo contiene (Angular).
///  - Unity -> Angular: Enviar(tipo, valor) dispara el evento 'unity-mensaje' en window
///    (ver Plugins/WebGL/PuenteWeb.jslib).
///  - Angular -> Unity: Angular llama a SendMessage(objeto, método, valor).
/// En el Editor no hay página: los mensajes solo se escriben en la consola.
/// </summary>
public static class AndroidPuente
{
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] private static extern void EnviarAlHostWeb(string tipo, string valor);
    [DllImport("__Internal")] private static extern string ObtenerConfigInicialWeb();
#endif

    public static void Enviar(string tipo, string valor)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        EnviarAlHostWeb(tipo, valor ?? "");
#else
        Debug.Log($"[Puente] {tipo}: {valor}");
#endif
    }

    /// <summary>
    /// Que Unity no se quede con todo el teclado: así Angular puede escribir en sus
    /// campos (el DNI de la estación, Ctrl+D...). Equivale a
    /// WebGLInput.captureAllKeyboardInput = false, pero por reflexión: en Unity 6.6
    /// esa clase ya no se puede usar directamente desde los scripts.
    /// </summary>
    public static void LiberarTeclado()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        System.Type tipo = System.Type.GetType("UnityEngine.WebGLInput, UnityEngine.WebGLModule");
        tipo?.GetProperty("captureAllKeyboardInput")?.SetValue(null, false);
#endif
    }

    /// <summary>El JSON de ConfigVisor que dejó Angular, o "" si no hay.</summary>
    public static string ObtenerConfigInicial()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        return ObtenerConfigInicialWeb();
#else
        return "";
#endif
    }
}
