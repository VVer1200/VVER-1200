using System;

// Presentation-only motion. All position and speed targets are visual fractions.
internal static class VisualMotion
{
    internal const int PumpCount = 4;
    private const float MaxFrameStep = 0.05f;
    private const float FullSpeedRampSeconds = 0.5f;

    internal static bool IsFinite(float value) => !float.IsNaN(value) && !float.IsInfinity(value);

    internal static float FrameStep(float deltaTime) => Math.Min(deltaTime, MaxFrameStep);

    internal static float Blend(float seconds, float rate) => 1f - (float)Math.Exp(-rate * seconds);

    internal static float Normalize(float value, float minimum, float maximum)
    {
        if (!IsFinite(value) || !IsFinite(minimum) || !IsFinite(maximum) || maximum <= minimum)
            return float.NaN;

        return Math.Max(0f, Math.Min(1f, (value - minimum) / (maximum - minimum)));
    }

    internal static float PumpTarget(bool[] active, float[] speed, int index)
    {
        if (active != null && index < active.Length && !active[index])
            return 0f;

        return speed != null && index < speed.Length ? Normalize(speed[index], 0f, 100f) : 1f;
    }

    // Integrate speed over the frame, including time spent at the target after a ramp ends.
    internal static float RotationStep(ref float speed, float target, float seconds, float degreesPerSecond)
    {
        if (!IsFinite(target))
            target = speed;

        float timeToTarget = Math.Abs(target - speed) * FullSpeedRampSeconds;
        float rampSeconds = Math.Min(seconds, timeToTarget);
        float nextSpeed = timeToTarget <= seconds
            ? target
            : speed + Math.Sign(target - speed) * rampSeconds / FullSpeedRampSeconds;
        float travel = (speed + nextSpeed) * 0.5f * rampSeconds + nextSpeed * (seconds - rampSeconds);
        speed = nextSpeed;
        return degreesPerSecond * travel;
    }
}
