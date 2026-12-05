using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

/// <summary>
/// Menú "GymFit" del Editor: hace por ti los pasos manuales de la guía (Semana 12).
///   1. Crear escenas: rig Humanoid de Y Bot (paso 8), escena Visor3D, escena
///      Entrenador (paso 11) y la lista de escenas del build.
///   2. Compilar para la Web (paso 12): deja el build en frontend/public/unity/visor3d.
/// </summary>
public static class GymFitConstructor
{
    const string RutaYBot = "Assets/Modelos/Personajes/Y Bot.fbx";
    const string RutaPiso = "Assets/Modelos/PisoOscuro.mat";
    const string RutaModelo = "Assets/Modelos/ModeloVisor.mat";
    const string EscenaVisor = "Assets/Scenes/Visor3D.unity";
    const string EscenaEntrenador = "Assets/Scenes/Entrenador.unity";
    static readonly Color FondoOscuro = new Color32(22, 25, 29, 255);

    [MenuItem("GymFit/1. Crear escenas (Visor3D y Entrenador)")]
    public static void CrearEscenas()
    {
        ModelImporter importador = AssetImporter.GetAtPath(RutaYBot) as ModelImporter;
        if (importador == null)
        {
            EditorUtility.DisplayDialog("GymFit", $"No encuentro {RutaYBot}.\nCopia ahí el Y Bot de Mixamo con ese nombre exacto.", "OK");
            return;
        }
        if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;

        // Paso 8: Animation Type = Humanoid, Avatar Definition = Create From This Model.
        if (importador.animationType != ModelImporterAnimationType.Human ||
            importador.avatarSetup != ModelImporterAvatarSetup.CreateFromThisModel)
        {
            importador.animationType = ModelImporterAnimationType.Human;
            importador.avatarSetup = ModelImporterAvatarSetup.CreateFromThisModel;
            importador.SaveAndReimport();
        }

        Directory.CreateDirectory("Assets/Scenes");
        CrearVisor();
        if (!CrearEntrenador()) return;

        // La primera escena es el visor; él decide si abre la del entrenador.
        EditorBuildSettings.scenes = new[]
        {
            new EditorBuildSettingsScene(EscenaVisor, true),
            new EditorBuildSettingsScene(EscenaEntrenador, true),
        };
        AssetDatabase.SaveAssets();
        EditorSceneManager.OpenScene(EscenaEntrenador);

        EditorUtility.DisplayDialog("GymFit",
            "Escenas creadas: Visor3D y Entrenador.\n\n" +
            "Para probar: selecciona EntrenadorController en la jerarquía, marca «Probar En Editor» y dale a Play. " +
            "Y Bot debe hacer sentadillas.", "OK");
    }

    static void CrearVisor()
    {
        var escena = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
        PrepararCamara(new Vector3(0, 0.6f, -3.2f), Vector3.zero, 60f);
        VisorController visor = new GameObject("VisorController").AddComponent<VisorController>();
        visor.material = MaterialLit(RutaModelo, Color.white);
        EditorSceneManager.SaveScene(escena, EscenaVisor);
    }

    static bool CrearEntrenador()
    {
        var escena = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
        PrepararCamara(new Vector3(0, 1.05f, 3.4f), new Vector3(0, 0.95f, 0), 40f);

        // Y Bot en (0, 0, 0), sin rotación: mira hacia +z, hacia la cámara.
        GameObject modelo = AssetDatabase.LoadAssetAtPath<GameObject>(RutaYBot);
        GameObject ybot = (GameObject)PrefabUtility.InstantiatePrefab(modelo);
        ybot.name = "Y Bot";
        ybot.transform.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
        Animator animator = ybot.GetComponent<Animator>();
        if (animator == null) animator = ybot.AddComponent<Animator>();
        animator.runtimeAnimatorController = null;   // sin controlador: el script mueve los huesos
        if (animator.avatar == null || !animator.avatar.isHuman)
        {
            EditorUtility.DisplayDialog("GymFit",
                "Y Bot no quedó como Humanoid. Selecciónalo en Project, pestaña Rig: Animation Type = Humanoid, Apply. " +
                "Luego vuelve a usar este menú.", "OK");
            return false;
        }

        // Piso oscuro.
        GameObject piso = GameObject.CreatePrimitive(PrimitiveType.Plane);
        piso.name = "Piso";
        piso.transform.localScale = new Vector3(0.6f, 1, 0.6f);
        piso.GetComponent<Renderer>().sharedMaterial = MaterialLit(RutaPiso, new Color32(42, 46, 52, 255));

        // El GameObject que recibe los mensajes de Angular: nombre exacto.
        EntrenadorController controlador = new GameObject("EntrenadorController").AddComponent<EntrenadorController>();
        controlador.avatar = animator;

        EditorSceneManager.SaveScene(escena, EscenaEntrenador);
        return true;
    }

    /// <summary>Un material URP Lit guardado como archivo (si ya existe, lo reutiliza).</summary>
    static Material MaterialLit(string ruta, Color color)
    {
        Material material = AssetDatabase.LoadAssetAtPath<Material>(ruta);
        if (material != null) return material;
        material = new Material(Shader.Find("Universal Render Pipeline/Lit")) { color = color };
        AssetDatabase.CreateAsset(material, ruta);
        return material;
    }

    static void PrepararCamara(Vector3 posicion, Vector3 mirarA, float campoDeVision)
    {
        Camera camara = Object.FindAnyObjectByType<Camera>();
        if (camara == null) return;
        camara.transform.position = posicion;
        camara.transform.LookAt(mirarA);
        camara.fieldOfView = campoDeVision;
        camara.clearFlags = CameraClearFlags.SolidColor;
        camara.backgroundColor = FondoOscuro;
    }

    [MenuItem("GymFit/2. Compilar para la Web")]
    public static void Compilar()
    {
        if (!BuildPipeline.IsBuildTargetSupported(BuildTargetGroup.WebGL, BuildTarget.WebGL))
        {
            EditorUtility.DisplayDialog("GymFit",
                "Falta el módulo «Web Build Support». Instálalo desde Unity Hub (Instalaciones → ⚙ → Añadir módulos) y reinicia Unity.", "OK");
            return;
        }
        if (!File.Exists(EscenaVisor) || !File.Exists(EscenaEntrenador))
        {
            EditorUtility.DisplayDialog("GymFit", "Primero usa «GymFit → 1. Crear escenas».", "OK");
            return;
        }

        // Unity_Android está dentro de gymfit, al lado de frontend.
        string salida = Path.GetFullPath(Path.Combine(Application.dataPath, "../../frontend/public/unity/visor3d"));
        if (!Directory.Exists(Path.GetDirectoryName(salida)))
        {
            EditorUtility.DisplayDialog("GymFit", $"No encuentro {Path.GetDirectoryName(salida)}.\nEl proyecto debe estar en gymfit/Unity_Android.", "OK");
            return;
        }

        // Sin compresión: así lo sirve ng serve sin configurar nada más.
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;

        BuildReport reporte = BuildPipeline.BuildPlayer(new BuildPlayerOptions
        {
            scenes = new[] { EscenaVisor, EscenaEntrenador },
            locationPathName = salida,   // la carpeta se llama visor3d: los archivos salen visor3d.loader.js, .data, .wasm...
            target = BuildTarget.WebGL,
            targetGroup = BuildTargetGroup.WebGL,
            options = BuildOptions.None,
        });

        if (reporte.summary.result != BuildResult.Succeeded)
        {
            EditorUtility.DisplayDialog("GymFit", "La compilación falló. Revisa la ventana Console.", "OK");
            return;
        }

        // De lo que genera Unity solo se necesita la carpeta Build.
        string index = Path.Combine(salida, "index.html");
        if (File.Exists(index)) File.Delete(index);
        string plantilla = Path.Combine(salida, "TemplateData");
        if (Directory.Exists(plantilla)) Directory.Delete(plantilla, true);

        EditorUtility.DisplayDialog("GymFit",
            $"Listo. El build quedó en:\n{salida}\\Build\n\nSi ng serve estaba abierto, reinícialo (Ctrl + C y npm start).", "OK");
    }
}
