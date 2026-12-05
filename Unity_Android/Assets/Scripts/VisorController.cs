using UnityEngine;
using UnityEngine.SceneManagement;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

/// <summary>
/// El visor de modelos de la página "Equipos 3D". Arma los modelos por código
/// (Mancuerna, Cubo, Esfera), así la escena solo necesita este GameObject.
///
/// Métodos que llama Angular (SendMessage): MostrarModelo, CambiarColor, SetAutoRotar, Reiniciar.
/// Mensajes que envía a Angular: listo, modelo, toque, autoRotar.
///
/// IMPORTANTE: el GameObject debe llamarse exactamente "VisorController".
/// </summary>
public class VisorController : MonoBehaviour
{
    public Transform pivote;
    public float velocidadGiro = 30f;
    // Material de los modelos. Tiene que estar en la escena: si los modelos solo se
    // crean por código, Unity no incluye su shader en el build y salen magenta.
    public Material material;

    static readonly string[] Nombres = { "Mancuerna", "Cubo", "Esfera" };

    GameObject[] modelos;
    Quaternion rotacionInicial;
    bool autoRotar = true;
    string modeloActual = "";

    void Start()
    {
        AndroidPuente.LiberarTeclado();   // el teclado sigue siendo de Angular
        // 1) Pedimos al host la configuración que eligió el usuario
        string json = AndroidPuente.ObtenerConfigInicial();
        ConfigVisor config = string.IsNullOrEmpty(json)
            ? new ConfigVisor()
            : JsonUtility.FromJson<ConfigVisor>(json);

        // El mismo build sirve a la estación de ejercicio: si el host pide la escena
        // del entrenador, se abre esa y este visor no hace nada más.
        if (config.escena == "Entrenador")
        {
            SceneManager.LoadScene("Entrenador");
            return;
        }

        if (pivote == null) pivote = new GameObject("Pivote").transform;
        rotacionInicial = pivote.rotation;

        CrearModelos();
        autoRotar = config.autoRotar;
        CambiarColor(config.color);
        MostrarModelo(config.modelo);

        AndroidPuente.Enviar("listo", modeloActual);
    }

    // ──────────── MÉTODOS QUE LLAMA EL HOST (SendMessage) ────────────

    public void MostrarModelo(string nombre)
    {
        int indice = System.Array.IndexOf(Nombres, nombre);
        if (indice < 0) indice = 0;
        for (int i = 0; i < modelos.Length; i++) modelos[i].SetActive(i == indice);
        modeloActual = Nombres[indice];
        AndroidPuente.Enviar("modelo", modeloActual);
    }

    public void CambiarColor(string hex)
    {
        if (!ColorUtility.TryParseHtmlString(hex, out Color color)) return;
        foreach (GameObject m in modelos)
            foreach (Renderer r in m.GetComponentsInChildren<Renderer>(true))
                r.material.color = color;
    }

    public void SetAutoRotar(string valor)
    {
        autoRotar = valor == "true";
        AndroidPuente.Enviar("autoRotar", autoRotar ? "true" : "false");
    }

    public void Reiniciar(string _)
    {
        pivote.rotation = rotacionInicial;
    }

    // ───────────────────────── CADA CUADRO ─────────────────────────

    void Update()
    {
        if (pivote == null) return;   // se abrió la escena del entrenador
        if (autoRotar) pivote.Rotate(0, velocidadGiro * Time.deltaTime, 0, Space.World);

        // Un clic sobre una pieza: se le avisa a Angular cuál fue.
        bool clic;
        Vector2 posicion;
#if ENABLE_INPUT_SYSTEM
        Mouse raton = Mouse.current;
        clic = raton != null && raton.leftButton.wasPressedThisFrame;
        posicion = raton != null ? raton.position.ReadValue() : Vector2.zero;
#else
        clic = Input.GetMouseButtonDown(0);
        posicion = Input.mousePosition;
#endif
        if (!clic || Camera.main == null) return;
        if (Physics.Raycast(Camera.main.ScreenPointToRay(posicion), out RaycastHit golpe))
            AndroidPuente.Enviar("toque", golpe.collider.name);
    }

    // ───────────────────────── MODELOS ─────────────────────────

    void CrearModelos()
    {
        GameObject mancuerna = new GameObject("Mancuerna");
        mancuerna.transform.SetParent(pivote, false);
        Pieza(PrimitiveType.Cylinder, "Barra", mancuerna.transform, Vector3.zero, new Vector3(0.08f, 0.6f, 0.08f));
        Pieza(PrimitiveType.Cylinder, "DiscoIzquierdo", mancuerna.transform, new Vector3(-0.5f, 0, 0), new Vector3(0.45f, 0.06f, 0.45f));
        Pieza(PrimitiveType.Cylinder, "DiscoDerecho", mancuerna.transform, new Vector3(0.5f, 0, 0), new Vector3(0.45f, 0.06f, 0.45f));

        GameObject cubo = Pieza(PrimitiveType.Cube, "Cubo", pivote, Vector3.zero, Vector3.one * 0.9f, false);
        GameObject esfera = Pieza(PrimitiveType.Sphere, "Esfera", pivote, Vector3.zero, Vector3.one, false);

        modelos = new[] { mancuerna, cubo, esfera };
    }

    GameObject Pieza(PrimitiveType tipo, string nombre, Transform padre, Vector3 posicion, Vector3 escala, bool acostada = true)
    {
        GameObject g = GameObject.CreatePrimitive(tipo);
        g.name = nombre;
        if (material != null) g.GetComponent<Renderer>().sharedMaterial = material;
        g.transform.SetParent(padre, false);
        g.transform.localPosition = posicion;
        if (acostada) g.transform.localRotation = Quaternion.Euler(0, 0, 90);   // el cilindro de Unity está de pie
        g.transform.localScale = escala;
        return g;
    }
}
