using UnityEngine;

/// <summary>
/// Mueve al avatar (Y Bot, rig Humanoid) con los puntos del cuerpo que detecta MediaPipe
/// en el navegador. Angular los envía unas 15–30 veces por segundo:
///     unityInstance.SendMessage("EntrenadorController", "Pose", "{\"p\":[x,y,z, x,y,z, …]}")
///
/// Los 12 puntos llegan en este orden (índices de MediaPipe Pose):
///     0 hombro izq (11)  1 hombro der (12)  2 codo izq (13)   3 codo der (14)
///     4 muñeca izq (15)  5 muñeca der (16)  6 cadera izq (23) 7 cadera der (24)
///     8 rodilla izq (25) 9 rodilla der (26) 10 tobillo izq (27) 11 tobillo der (28)
/// en metros, con el centro de la cadera como origen, x hacia la derecha de la imagen,
/// y hacia ABAJO y z más pequeño = más cerca de la cámara.
///
/// La idea: cada hueso (brazo, antebrazo, muslo, pierna, columna) se gira para que
/// apunte hacia donde apunta el mismo segmento de la persona.
///
/// IMPORTANTE: el GameObject debe llamarse exactamente "EntrenadorController".
/// </summary>
public class EntrenadorController : MonoBehaviour
{
    [Header("Referencias de la escena")]
    public Animator avatar;              // Y Bot con su Animator (sin controlador)

    [Header("Movimiento")]
    [Range(0f, 1f)] public float suavizado = 0.5f;   // 0 = sin suavizar, 0.9 = muy suave
    public bool espejo = true;           // levantas la derecha → el avatar levanta la del mismo lado de la pantalla

    [System.Serializable]
    class MensajePose { public float[] p; }

    // Hueso que se gira → hueso que marca su punta → puntos (inicio, fin) que dan la dirección.
    struct Segmento
    {
        public HumanBodyBones hueso, punta; public int desde, hasta;
        public Segmento(HumanBodyBones h, HumanBodyBones t, int a, int b) { hueso = h; punta = t; desde = a; hasta = b; }
    }

    // En orden de padre a hijo: primero el brazo y después el antebrazo.
    static readonly Segmento[] Segmentos =
    {
        new Segmento(HumanBodyBones.LeftUpperArm,  HumanBodyBones.LeftLowerArm,  0, 2),
        new Segmento(HumanBodyBones.LeftLowerArm,  HumanBodyBones.LeftHand,      2, 4),
        new Segmento(HumanBodyBones.RightUpperArm, HumanBodyBones.RightLowerArm, 1, 3),
        new Segmento(HumanBodyBones.RightLowerArm, HumanBodyBones.RightHand,     3, 5),
        new Segmento(HumanBodyBones.LeftUpperLeg,  HumanBodyBones.LeftLowerLeg,  6, 8),
        new Segmento(HumanBodyBones.LeftLowerLeg,  HumanBodyBones.LeftFoot,      8, 10),
        new Segmento(HumanBodyBones.RightUpperLeg, HumanBodyBones.RightLowerLeg, 7, 9),
        new Segmento(HumanBodyBones.RightLowerLeg, HumanBodyBones.RightFoot,     9, 11),
    };

    readonly Vector3[] puntos = new Vector3[12];
    bool hayPose;
    Transform caderas, columna, cuello;
    Vector3 caderasReposo;
    float pieReposo;                      // altura de los pies parados: el avatar no se hunde ni flota
    Transform[] todos;
    Quaternion[] rotacionesReposo;

    void Start()
    {
        AndroidPuente.LiberarTeclado();   // el teclado sigue siendo de Angular
        caderas = avatar.GetBoneTransform(HumanBodyBones.Hips);
        columna = avatar.GetBoneTransform(HumanBodyBones.Spine);
        cuello = avatar.GetBoneTransform(HumanBodyBones.Neck);
        caderasReposo = caderas.localPosition;
        pieReposo = PieMasBajo();

        // Se guarda la pose de reposo (T) para volver a ella antes de cada cuadro.
        todos = avatar.GetComponentsInChildren<Transform>();
        rotacionesReposo = new Quaternion[todos.Length];
        for (int i = 0; i < todos.Length; i++) rotacionesReposo[i] = todos[i].localRotation;

        AndroidPuente.Enviar("listo", "Entrenador");
    }

    // ──────────── MÉTODOS QUE LLAMA EL HOST (SendMessage) ────────────

    /// <summary>Recibe los 12 puntos en JSON: {"p":[36 números]}.</summary>
    public void Pose(string json)
    {
        MensajePose m = JsonUtility.FromJson<MensajePose>(json);
        if (m == null || m.p == null || m.p.Length < 36) return;

        for (int i = 0; i < 12; i++)
        {
            // De MediaPipe a Unity: y hacia arriba y z hacia la cámara.
            // El avatar mira a la cámara: su izquierda queda en -x.
            Vector3 v = new Vector3(-m.p[i * 3], -m.p[i * 3 + 1], -m.p[i * 3 + 2]);
            int destino = i;
            if (espejo)
            {
                v.x = -v.x;                               // reflejo, como un espejo
                destino = i % 2 == 0 ? i + 1 : i - 1;     // y la izquierda de la persona mueve la derecha del avatar
            }
            // Suavizado: mezcla el punto nuevo con el anterior para que no tiemble.
            puntos[destino] = hayPose ? Vector3.Lerp(v, puntos[destino], suavizado) : v;
        }
        hayPose = true;
    }

    /// <summary>"true" o "false".</summary>
    public void SetEspejo(string valor) { espejo = valor == "true"; hayPose = false; }

    /// <summary>Vuelve a la pose de reposo (cuando la persona sale de la cámara).</summary>
    public void Reposo(string _) { hayPose = false; }

    // ───────────────────────── CADA CUADRO ─────────────────────────

    void LateUpdate()
    {
        // 1) Pose de reposo
        for (int i = 0; i < todos.Length; i++) todos[i].localRotation = rotacionesReposo[i];
        caderas.localPosition = caderasReposo;
        if (!hayPose) return;

        // 2) El cuerpo gira hacia donde mira la persona (línea de la cadera, solo en horizontal)
        Vector3 cadera = puntos[6] - puntos[7];           // de la cadera derecha a la izquierda
        Vector3 caderaAvatar = avatar.GetBoneTransform(HumanBodyBones.LeftUpperLeg).position
                             - avatar.GetBoneTransform(HumanBodyBones.RightUpperLeg).position;
        cadera.y = 0; caderaAvatar.y = 0;
        if (cadera.sqrMagnitude > 1e-4f)
            caderas.rotation = Quaternion.FromToRotation(caderaAvatar, cadera) * caderas.rotation;

        // 3) La columna: del centro de la cadera al centro de los hombros
        Vector3 centroCadera = (puntos[6] + puntos[7]) * 0.5f;
        Vector3 centroHombros = (puntos[0] + puntos[1]) * 0.5f;
        Apuntar(columna, cuello.position - columna.position, centroHombros - centroCadera);

        // 4) Brazos y piernas
        foreach (Segmento s in Segmentos)
        {
            Transform hueso = avatar.GetBoneTransform(s.hueso);
            Transform punta = avatar.GetBoneTransform(s.punta);
            Apuntar(hueso, punta.position - hueso.position, puntos[s.hasta] - puntos[s.desde]);
        }

        // 5) Que los pies sigan en el piso (en la sentadilla la cadera baja)
        caderas.position += Vector3.up * (pieReposo - PieMasBajo());
    }

    /// <summary>Gira el hueso lo justo para que su dirección actual pase a ser la deseada.</summary>
    static void Apuntar(Transform hueso, Vector3 actual, Vector3 deseada)
    {
        if (deseada.sqrMagnitude < 1e-6f) return;
        hueso.rotation = Quaternion.FromToRotation(actual, deseada) * hueso.rotation;
    }

    float PieMasBajo()
    {
        return Mathf.Min(avatar.GetBoneTransform(HumanBodyBones.LeftFoot).position.y,
                         avatar.GetBoneTransform(HumanBodyBones.RightFoot).position.y);
    }

#if UNITY_EDITOR
    // Prueba en el Editor sin navegador: una sentadilla que sube y baja.
    [Header("Solo Editor")]
    public bool probarEnEditor;
    void Update()
    {
        if (!probarEnEditor) return;
        float t = (1 - Mathf.Cos(Time.time * 2f)) * 0.5f;      // 0 parado, 1 abajo
        float a = 85 * t * Mathf.Deg2Rad, b = 25 * t * Mathf.Deg2Rad;
        // Puntos en coordenadas de MediaPipe (y hacia abajo, z menor = más cerca)
        float[] p = new float[36];
        void Poner(int i, float x, float y, float z) { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; }
        float caderaY = 0, rodY = Mathf.Cos(a) * 0.42f, rodZ = -Mathf.Sin(a) * 0.42f;
        float tobY = rodY + Mathf.Cos(b) * 0.42f, tobZ = rodZ + Mathf.Sin(b) * 0.42f;
        Poner(0, 0.18f, -0.5f, 0); Poner(1, -0.18f, -0.5f, 0);
        Poner(2, 0.2f, -0.5f, -0.28f); Poner(3, -0.2f, -0.5f, -0.28f);
        Poner(4, 0.2f, -0.5f, -0.55f); Poner(5, -0.2f, -0.5f, -0.55f);
        Poner(6, 0.1f, caderaY, 0); Poner(7, -0.1f, caderaY, 0);
        Poner(8, 0.12f, rodY, rodZ); Poner(9, -0.12f, rodY, rodZ);
        Poner(10, 0.12f, tobY, tobZ); Poner(11, -0.12f, tobY, tobZ);
        Pose(JsonUtility.ToJson(new MensajePose { p = p }));
    }
#endif
}
