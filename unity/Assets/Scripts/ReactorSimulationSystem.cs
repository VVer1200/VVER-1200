using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Networking;

/// <summary>
/// Central simulation engine for the nuclear reactor control room.
/// Integrates with the VVER-1200 real-time Node.js/TypeScript simulation server on localhost:3000
/// with automatic offline physics fallback.
/// </summary>
public class ReactorSimulationSystem : MonoBehaviour
{
    public static ReactorSimulationSystem Instance { get; private set; }

    [Header("VVER-1200 Server Integration")]
    public string serverBaseUrl = "http://localhost:3000";
    public bool isConnectedToServer = false;
    public string serverStatusString = "Инициализация...";

    [Header("Reactor Core State")]
    [Range(0f, 3600f)] public float thermalPower = 3200f; // MW(th)
    [Range(0f, 100f)] public float controlRodsPosition = 30f; // % inserted (0% = extracted, 100% = inserted)
    public float reactivity = 0f; // pcm
    public float fuelTemperature = 850f; // °C
    public float reactorPeriod = 9999f; // sec
    public float targetPower = 3200f;
    public bool isAutomaticControl = true;
    public bool isScramActive = false; // AZ-1 / AZ-5 emergency scram

    [Header("Primary Cooling Loop (Loop 1)")]
    public float primaryPressure = 16.2f; // MPa (nominal 16.2)
    public float coolantTempIn = 298.2f; // °C
    public float coolantTempOut = 328.9f; // °C
    public float totalCoolantFlow = 86000f; // kg/s
    public float pzrLevel = 8.45f; // m
    public float[] pumpSpeeds = new float[4] { 100f, 100f, 100f, 100f }; // %
    public bool[] pumpActive = new bool[4] { true, true, true, true };

    [Header("Secondary Loop & Turbine (Loop 2)")]
    public float secondaryPressure = 7.0f; // MPa
    public float steamFlow = 1773f; // kg/s
    public float turbineRPM = 3000f; // RPM
    public float electricPower = 1200f; // MW(e)
    public float gridFrequency = 50.0f; // Hz
    public bool turbineOnline = true;
    public bool gridConnected = true;

    [Header("Radiation & Safety")]
    public float radiationControlRoom = 12f; // uR/h (safe background)
    public float radiationReactorHall = 18f; // uR/h
    public bool safetyECCS = true; // САОЗ
    public bool containmentSealed = true; // Гермооболочка

    [Header("Event Log")]
    public List<string> eventLog = new List<string>();
    public event Action OnStateChanged;

    private Coroutine _syncCoroutine;
    private UnityWebRequest _activeTelemetryRequest;
    private readonly List<UnityWebRequest> _activeCommandRequests = new List<UnityWebRequest>();
    private bool _isShuttingDown = false;
    private float _timeSinceLastUpdate = 0f;

    private void Awake()
    {
        if (Instance != null && Instance != this)
        {
            Destroy(gameObject);
            return;
        }
        Instance = this;
        DontDestroyOnLoad(gameObject);
    }

    private void Start()
    {
        LogEvent($"[{GetTimestamp()}] Симулятор ВВЭР-1200 инициализирован.");
        _syncCoroutine = StartCoroutine(SyncWithVverServerCoroutine());
    }

    private void StopServerConnection()
    {
        _isShuttingDown = true;

        // Прерываем активный запрос телеметрии.
        if (_activeTelemetryRequest != null)
        {
            _activeTelemetryRequest.Abort();
            _activeTelemetryRequest = null;
        }

        // Прерываем все незавершённые команды, отправленные на сервер.
        for (int i = _activeCommandRequests.Count - 1; i >= 0; i--)
        {
            UnityWebRequest request = _activeCommandRequests[i];