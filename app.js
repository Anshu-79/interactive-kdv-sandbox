// ==========================================================================
// LDG-PINN Explorer — Application Logic
// ==========================================================================

// --- GLOBAL STATE ---
let currentData = null;
let trainerData = null;
let isPlaying = false;
let playInterval;
let trainingInterval;

// Shared dark-theme Plotly layout fragments
const PLOTLY_DARK = {
  font: { color: "#8b96b3", family: "Inter, sans-serif" },
  gridcolor: "rgba(255,255,255,0.06)",
  zerolinecolor: "rgba(255,255,255,0.12)",
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
};

function darkAxis(extra) {
  return Object.assign(
    {
      gridcolor: PLOTLY_DARK.gridcolor,
      zerolinecolor: PLOTLY_DARK.zerolinecolor,
      color: "#8b96b3",
      titlefont: { color: "#8b96b3" },
    },
    extra
  );
}

// --- TAB SWITCHING LOGIC ---
function switchTab(tab) {
  const viewSandbox = document.getElementById("view-sandbox");
  const viewTrainer = document.getElementById("view-trainer");
  const tabSandboxBtn = document.getElementById("tab-sandbox");
  const tabTrainerBtn = document.getElementById("tab-trainer");

  viewSandbox.classList.toggle("hidden", tab !== "sandbox");
  viewTrainer.classList.toggle("hidden", tab !== "trainer");

  if (tab === "sandbox") {
    viewSandbox.classList.remove("fade-in");
    void viewSandbox.offsetWidth;
    viewSandbox.classList.add("fade-in");

    tabSandboxBtn.classList.add("active");
    tabTrainerBtn.classList.remove("active");
    renderWavePlot(document.getElementById("time-slider").value);
  } else {
    viewTrainer.classList.remove("fade-in");
    void viewTrainer.offsetWidth;
    viewTrainer.classList.add("fade-in");

    tabTrainerBtn.classList.add("active");
    tabSandboxBtn.classList.remove("active");
    if (isPlaying) togglePlay();
    initLossPlot();
  }
}

// --- INITIALIZATION ---
function initApp() {
  // 1. Load Sandbox Data
  if (typeof KDV_PAYLOAD !== "undefined") {
    currentData = KDV_PAYLOAD;
    renderWavePlot("0.0");
  } else {
    console.warn("Could not find KDV_PAYLOAD. Check your kdv_data.js file.");
  }

  // 2. Load Trainer Data
  if (typeof TRAINER_PAYLOAD !== "undefined") {
    trainerData = TRAINER_PAYLOAD;
  } else {
    console.warn("Could not find TRAINER_PAYLOAD. Check your trainer_data.js file.");
  }
}

// --- TAB 1: SANDBOX RENDERING ---
function renderWavePlot(t_val) {
  if (!currentData) return;
  const t_str = parseFloat(t_val).toFixed(1);
  const frame = currentData.time_steps[t_str];
  const metrics = currentData.metrics[t_str];
  if (!frame) return;

  const traces = [];

  // Exact Soliton (Base)
  traces.push({
    x: frame.x, y: frame.exact, mode: "lines",
    name: "Exact", line: { color: "#94a3b8", width: 4 }, opacity: 0.25,
  });

  // Quad-PINN (Orange)
  if (document.getElementById("chk-quad").checked && frame.models["Quad-PINN"]) {
    traces.push({
      x: frame.x, y: frame.models["Quad-PINN"], mode: "lines",
      name: "Quad-PINN", line: { color: "#fb923c", dash: "dash", width: 2 },
    });
  }

  // Standard PINN (Green)
  if (document.getElementById("chk-std").checked && frame.models["Standard PINN"]) {
    traces.push({
      x: frame.x, y: frame.models["Standard PINN"], mode: "lines",
      name: "Standard PINN", line: { color: "#34d399", dash: "dot", width: 2 },
    });
  }

  // VPINN (Red)
  if (document.getElementById("chk-v").checked && frame.models["VPINN"]) {
    traces.push({
      x: frame.x, y: frame.models["VPINN"], mode: "lines",
      name: "VPINN", line: { color: "#f87171", dash: "dashdot", width: 2 },
    });
  }

  // FOS-PINN (Purple)
  if (document.getElementById("chk-fos").checked && frame.models["FOS-PINN"]) {
    traces.push({
      x: frame.x, y: frame.models["FOS-PINN"], mode: "lines",
      name: "FOS-PINN", line: { color: "#c084fc", dash: "dot", width: 2 },
    });
  }

  // LDG-PINN (Primary Cyan — rendered last so it sits on top, with glow)
  if (document.getElementById("chk-ldg").checked && frame.models["LDG-PINN"]) {
    traces.push({
      x: frame.x, y: frame.models["LDG-PINN"], mode: "lines",
      name: "LDG-PINN", line: { color: "#22d3ee", width: 3.5 },
    });
  }

  const layout = {
    margin: { l: 44, r: 20, t: 36, b: 40 },
    title: { text: `Wave at T=${t_str}`, font: { size: 15, color: "#eaf0fb" } },
    showlegend: false,
    xaxis: darkAxis({ title: "Spatial (x)", fixedrange: true }),
    yaxis: darkAxis({ title: "Amplitude u(x,t)", range: [-8, 18.0], fixedrange: true }),
    paper_bgcolor: PLOTLY_DARK.paper_bgcolor,
    plot_bgcolor: PLOTLY_DARK.plot_bgcolor,
    font: PLOTLY_DARK.font,
  };

  Plotly.react("wave-plot", traces, layout, { displayModeBar: false, responsive: true });

  document.getElementById("time-val").innerText = t_str;

  const modelMeta = [
    { key: "LDG-PINN", metricId: "metric-l2-ldg", chk: "chk-ldg" },
    { key: "Quad-PINN", metricId: "metric-l2-quad", chk: "chk-quad" },
    { key: "Standard PINN", metricId: "metric-l2-std", chk: "chk-std" },
    { key: "VPINN", metricId: "metric-l2-v", chk: "chk-v" },
    { key: "FOS-PINN", metricId: "metric-l2-fos", chk: "chk-fos" },
  ];

  modelMeta.forEach(({ key, metricId }) => {
    if (metrics[key]) {
      flashMetric(metricId, metrics[key].l2.toExponential(2));
    }
  });

  updateMetricDimming();
}

function updateMetricDimming() {
  const map = [
    ["chk-ldg", "metric-card-ldg"],
    ["chk-quad", "metric-card-quad"],
    ["chk-std", "metric-card-std"],
    ["chk-v", "metric-card-v"],
    ["chk-fos", "metric-card-fos"],
  ];
  map.forEach(([chkId, cardId]) => {
    const checked = document.getElementById(chkId).checked;
    document.getElementById(cardId).classList.toggle("dim", !checked);
  });
}

function flashMetric(id, value) {
  const el = document.getElementById(id);
  el.innerText = value;
  el.classList.remove("metric-flash");
  void el.offsetWidth;
  el.classList.add("metric-flash");
}

// --- SANDBOX PLAYBACK CONTROLS ---
function togglePlay() {
  const btn = document.getElementById("btn-play");
  const slider = document.getElementById("time-slider");

  if (isPlaying) {
    clearInterval(playInterval);
    btn.innerText = "Play";
    btn.classList.remove("playing");
  } else {
    btn.innerText = "Pause";
    btn.classList.add("playing");

    if (parseFloat(slider.value) >= parseFloat(slider.max)) {
      slider.value = slider.min;
    }

    playInterval = setInterval(() => {
      let val = parseFloat(slider.value);
      const max = parseFloat(slider.max);
      const step = parseFloat(slider.step);

      if (val >= max) {
        togglePlay();
      } else {
        slider.value = (val + step).toFixed(1);
        renderWavePlot(slider.value);
      }
    }, 100);
  }
  isPlaying = !isPlaying;
}

// Sandbox Event Listeners
document.getElementById("time-slider").addEventListener("input", (e) => {
  if (isPlaying) togglePlay();
  renderWavePlot(e.target.value);
});

const checkboxes = ["chk-ldg", "chk-quad", "chk-std", "chk-v", "chk-fos"];
checkboxes.forEach((id) => {
  const input = document.getElementById(id);
  input.addEventListener("change", () => {
    input.closest(".chip").classList.toggle("checked", input.checked);
    renderWavePlot(document.getElementById("time-slider").value);
  });
});

// --- TAB 2: MICRO-TRAINER LOGIC ---
function initLossPlot() {
  const lossLayout = {
    margin: { l: 54, r: 20, t: 34, b: 40 },
    title: { text: "Training Loss Convergence", font: { size: 14, color: "#eaf0fb" } },
    xaxis: darkAxis({ title: "Epochs (UI Steps)", range: [0, 5000] }),
    yaxis: darkAxis({ type: "log", title: "Total Loss" }),
    paper_bgcolor: PLOTLY_DARK.paper_bgcolor,
    plot_bgcolor: PLOTLY_DARK.plot_bgcolor,
    font: PLOTLY_DARK.font,
  };

  Plotly.newPlot(
    "loss-plot",
    [{ x: [], y: [], type: "scatter", mode: "lines", line: { color: "#22d3ee", width: 3 } }],
    lossLayout,
    { displayModeBar: false, responsive: true }
  );

  const waveLayout = {
    margin: { l: 44, r: 20, t: 34, b: 40 },
    title: { text: "Wave Reconstruction (Awaiting Training...)", font: { size: 14, color: "#eaf0fb" } },
    xaxis: darkAxis({ title: "Spatial (x)" }),
    yaxis: darkAxis({ title: "Amplitude", range: [-5.0, 18.0] }),
    paper_bgcolor: PLOTLY_DARK.paper_bgcolor,
    plot_bgcolor: PLOTLY_DARK.plot_bgcolor,
    font: PLOTLY_DARK.font,
  };
  Plotly.newPlot("trainer-wave-plot", [], waveLayout, { displayModeBar: false, responsive: true });
}

function startTraining() {
  if (!trainerData) {
    alert("Trainer data not loaded yet! Please check trainer_data.js.");
    return;
  }

  clearInterval(trainingInterval);
  initLossPlot();

  const btn = document.getElementById("btn-train");
  btn.innerText = "Training LDG-PINN...";
  btn.classList.add("disabled", "training");

  const k = document.getElementById("k-slider").value;
  const l = document.getElementById("layer-select").value;
  const w = document.getElementById("width-select").value;

  const targetEpoch = parseInt(document.getElementById("epoch-slider").value);

  const configKey = `K${k}_L${l}_W${w}`;
  const runData = trainerData[configKey];

  if (!runData) {
    alert(`Configuration ${configKey} not found in the offline matrix.`);
    btn.innerText = "Start Training Loop";
    btn.classList.remove("disabled", "training");
    return;
  }

  let currentStep = 0;

  trainingInterval = setInterval(() => {
    const currentLoss = runData.loss_history[currentStep];
    const trueEpoch = currentStep * 100;
    Plotly.extendTraces("loss-plot", { x: [[trueEpoch]], y: [[currentLoss]] }, [0]);

    const currentWave = runData.wave_history[currentStep];
    updateTrainedWave(currentWave, trainerData.exact_wave, trainerData.x_test, trueEpoch);

    currentStep++;

    if (currentStep >= targetEpoch || currentStep >= runData.loss_history.length) {
      clearInterval(trainingInterval);
      btn.innerText = "Start Training Loop";
      btn.classList.remove("disabled", "training");
    }
  }, 40);
}

function updateTrainedWave(predWave, exactWave, xData, currentEpoch) {
  const traces = [
    { x: xData, y: exactWave, name: "Exact", line: { color: "#94a3b8", width: 4 }, opacity: 0.25 },
    { x: xData, y: predWave, name: "LDG-PINN", line: { color: "#22d3ee", width: 3 } },
  ];

  const layout = {
    margin: { l: 44, r: 20, t: 34, b: 40 },
    title: { text: `Wave State at Epoch UI-Step ${currentEpoch}`, font: { size: 14, color: "#eaf0fb" } },
    showlegend: true,
    legend: { x: 0.05, y: 0.95, bgcolor: "rgba(17,24,39,0.7)", font: { color: "#8b96b3" } },
    xaxis: darkAxis({ title: "Spatial (x)" }),
    yaxis: darkAxis({ title: "Amplitude", range: [-5.0, 18.0] }),
    paper_bgcolor: PLOTLY_DARK.paper_bgcolor,
    plot_bgcolor: PLOTLY_DARK.plot_bgcolor,
    font: PLOTLY_DARK.font,
  };

  Plotly.react("trainer-wave-plot", traces, layout, { displayModeBar: false, responsive: true });
}

function showTrainedWave(predWave, exactWave, xData, stoppedEpoch) {
  const traces = [
    { x: xData, y: exactWave, name: "Exact", line: { color: "#94a3b8", width: 4 }, opacity: 0.25 },
    { x: xData, y: predWave, name: "LDG-PINN", line: { color: "#22d3ee", width: 3 } },
  ];

  const layout = {
    margin: { l: 44, r: 20, t: 34, b: 40 },
    title: { text: `Wave State at Epoch ${stoppedEpoch}`, font: { size: 14, color: "#eaf0fb" } },
    showlegend: true,
    legend: { x: 0.05, y: 0.95, bgcolor: "rgba(17,24,39,0.7)", font: { color: "#8b96b3" } },
    xaxis: darkAxis({ title: "Spatial (x)" }),
    yaxis: darkAxis({ title: "Amplitude", range: [-5.0, 18.0] }),
    paper_bgcolor: PLOTLY_DARK.paper_bgcolor,
    plot_bgcolor: PLOTLY_DARK.plot_bgcolor,
    font: PLOTLY_DARK.font,
  };

  Plotly.react("trainer-wave-plot", traces, layout, { displayModeBar: false, responsive: true });
}

// Boot up the application
initApp();

// Keep plots correctly sized across orientation changes / mobile resizes
window.addEventListener("resize", () => {
  ["wave-plot", "loss-plot", "trainer-wave-plot"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && el.querySelector(".plotly")) {
      Plotly.Plots.resize(el);
    }
  });
});
