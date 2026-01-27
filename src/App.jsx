import { useEffect, useMemo, useRef, useState } from "react";

const driveCommands = [
  { id: "forward", label: "前进" },
  { id: "backward", label: "后退" },
  { id: "left", label: "左转" },
  { id: "right", label: "右转" },
  { id: "rotate-left", label: "原地左转" },
  { id: "rotate-right", label: "原地右转" },
  { id: "dock", label: "返回基站", kind: "primary" },
];

const taskCommands = [
  { id: "spray", label: "喷洒作业" },
  { id: "scan", label: "作物扫描" },
  { id: "soil", label: "土壤采样" },
  { id: "row-follow", label: "行间跟随", kind: "ghost" },
  { id: "edge-patrol", label: "地块巡边", kind: "ghost" },
];

const modeMap = { manual: 0, semi: 1, auto: 2 };

function useSlots(initial = {}) {
  const [slots, setSlots] = useState(initial);

  const setSlot = (id, value) => {
    setSlots((prev) => ({ ...prev, [id]: value }));
  };

  const incSlot = (id) => {
    setSlots((prev) => {
      const next = (Number(prev[id]) || 0) + 1;
      return { ...prev, [id]: next };
    });
  };

  return { slots, setSlot, incSlot };
}

function useLog() {
  const [logs, setLogs] = useState([]);

  const append = (type, message) => {
    setLogs((prev) => {
      const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
      const next = [...prev, { type, message, time }];
      return next.slice(-200);
    });
  };

  const clear = () => setLogs([]);

  return { logs, append, clear };
}

function useTelemetry() {
  const [telemetry, setTelemetry] = useState({
    battery: 92,
    speed: 0,
    temperature: 24.6,
    humidity: 68,
    soil: 41,
    heading: 90,
  });

  useEffect(() => {
    let t = 0;
    const timer = setInterval(() => {
      t += 0.15;
      const battery = Math.max(15, telemetry.battery - 0.003);
      const speed = Math.max(0, 3 * Math.abs(Math.sin(t)) + Math.random() * 0.4 - 0.2);
      setTelemetry((prev) => ({
        ...prev,
        battery,
        speed,
        temperature: 24.5 + Math.sin(t / 3) * 1.5,
        humidity: 68 + Math.sin(t / 2) * 4,
        soil: 41 + Math.sin(t / 4) * 3,
      }));
    }, 300);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return [telemetry, setTelemetry];
}

function useCanvasMap(canvasRef, setTelemetry) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    let path = [];
    let raf;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2);
      gradient.addColorStop(0, "rgba(0, 50, 100, 0.2)");
      gradient.addColorStop(1, "rgba(5, 15, 35, 1)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(0, 255, 255, 0.3)";
      ctx.lineWidth = 1;
      const grid = 24;
      for (let x = 0; x <= w; x += grid) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += grid) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const baseX = 40;
      const baseY = h - 40;
      const glowGradient = ctx.createRadialGradient(baseX, baseY, 0, baseX, baseY, 20);
      glowGradient.addColorStop(0, "rgba(0, 255, 100, 0.8)");
      glowGradient.addColorStop(1, "rgba(0, 255, 100, 0)");
      ctx.fillStyle = glowGradient;
      ctx.fillRect(baseX - 25, baseY - 25, 50, 50);

      ctx.fillStyle = "#00ff64";
      ctx.beginPath();
      ctx.arc(baseX, baseY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(0, 255, 100, 0.8)";
      ctx.lineWidth = 2;
      const time = Date.now() / 1000;
      const pulseSize = 14 + Math.sin(time * 2) * 4;
      ctx.strokeRect(baseX - pulseSize, baseY - pulseSize, pulseSize * 2, pulseSize * 2);

      if (path.length === 0) {
        const cx = w * 0.45;
        const cy = h * 0.55;
        for (let i = 0; i < 160; i++) {
          const px = cx + i * 1.3 + Math.sin(i / 10) * 6;
          const py = cy + Math.sin(i / 7) * 12;
          path.push({ x: px, y: py });
        }
      }

      ctx.strokeStyle = "#00ffff";
      ctx.lineWidth = 3;
      ctx.shadowColor = "#00ffff";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      path.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;

      const idx = Math.floor((Date.now() / 80) % path.length);
      const current = path[idx];
      const prev = path[(idx - 1 + path.length) % path.length];
      const angle = Math.atan2(current.y - prev.y, current.x - prev.x);

      const deg = ((angle * 180) / Math.PI + 360) % 360;
      setTelemetry((prev) => ({ ...prev, heading: deg }));

      const workArea1 = { x: w * 0.2, y: h * 0.2, width: w * 0.25, height: h * 0.15 };
      const workArea2 = { x: w * 0.55, y: h * 0.25, width: w * 0.3, height: h * 0.22 };

      const areaGradient1 = ctx.createRadialGradient(
        workArea1.x + workArea1.width / 2,
        workArea1.y + workArea1.height / 2,
        0,
        workArea1.x + workArea1.width / 2,
        workArea1.y + workArea1.height / 2,
        Math.max(workArea1.width, workArea1.height) / 2
      );
      areaGradient1.addColorStop(0, "rgba(255, 200, 0, 0.3)");
      areaGradient1.addColorStop(1, "rgba(255, 200, 0, 0)");
      ctx.fillStyle = areaGradient1;
      ctx.fillRect(workArea1.x - 10, workArea1.y - 10, workArea1.width + 20, workArea1.height + 20);

      ctx.fillStyle = "rgba(255, 200, 0, 0.2)";
      ctx.strokeStyle = "rgba(255, 200, 0, 0.9)";
      ctx.lineWidth = 2;
      ctx.shadowColor = "#ffc800";
      ctx.shadowBlur = 8;
      ctx.strokeRect(workArea1.x, workArea1.y, workArea1.width, workArea1.height);
      ctx.fillRect(workArea1.x, workArea1.y, workArea1.width, workArea1.height);

      const areaGradient2 = ctx.createRadialGradient(
        workArea2.x + workArea2.width / 2,
        workArea2.y + workArea2.height / 2,
        0,
        workArea2.x + workArea2.width / 2,
        workArea2.y + workArea2.height / 2,
        Math.max(workArea2.width, workArea2.height) / 2
      );
      areaGradient2.addColorStop(0, "rgba(255, 100, 200, 0.3)");
      areaGradient2.addColorStop(1, "rgba(255, 100, 200, 0)");
      ctx.fillStyle = areaGradient2;
      ctx.fillRect(workArea2.x - 10, workArea2.y - 10, workArea2.width + 20, workArea2.height + 20);

      ctx.fillStyle = "rgba(255, 100, 200, 0.2)";
      ctx.strokeStyle = "rgba(255, 100, 200, 0.9)";
      ctx.strokeRect(workArea2.x, workArea2.y, workArea2.width, workArea2.height);
      ctx.fillRect(workArea2.x, workArea2.y, workArea2.width, workArea2.height);

      ctx.shadowBlur = 0;
      ctx.save();
      ctx.translate(current.x, current.y);
      ctx.rotate(angle);

      const robotGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
      robotGlow.addColorStop(0, "rgba(0, 255, 255, 0.6)");
      robotGlow.addColorStop(1, "rgba(0, 255, 255, 0)");
      ctx.fillStyle = robotGlow;
      ctx.fillRect(-25, -25, 50, 50);

      const robotGradient = ctx.createLinearGradient(-10, 0, 10, 0);
      robotGradient.addColorStop(0, "#00ffff");
      robotGradient.addColorStop(1, "#007bff");
      ctx.fillStyle = robotGradient;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.shadowColor = "#00ffff";
      ctx.shadowBlur = 10;

      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-10, 8);
      ctx.lineTo(-10, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [canvasRef, setTelemetry]);
}

export default function App() {
  const { slots, setSlot, incSlot } = useSlots({
    mode: 0,
    estop: 0,
    "linear-speed": 40,
    "angular-speed": 30,
    "auto-log": 1,
    spray: 0,
    scan: 0,
    soil: 0,
    "row-follow": 0,
    "edge-patrol": 0,
  });
  const { logs, append, clear } = useLog();
  const [telemetry, setTelemetry] = useTelemetry();
  const [mode, setMode] = useState("manual");
  const [linearSpeed, setLinearSpeed] = useState(40);
  const [angularSpeed, setAngularSpeed] = useState(30);
  const [forwardLive, setForwardLive] = useState(0);
  const [turnLive, setTurnLive] = useState(0);
  const [wheelStates, setWheelStates] = useState({
    "前左轮": 0,
    "中左轮": 0,
    "后左轮": 0,
    "前右轮": 0,
    "中右轮": 0,
    "后右轮": 0,
  });
  const canvasRef = useRef(null);
  const joystickRef = useRef(null);
  const joystickHandleRef = useRef(null);
  const appendRef = useRef(append);
  const draggingRef = useRef(false);
  const isTouchRef = useRef(false);

  // 更新 append 引用
  useEffect(() => {
    appendRef.current = append;
  }, [append]);

  useCanvasMap(canvasRef, setTelemetry);

  useEffect(() => {
    append("sys", "本地 UI 初始化完成（React 版，本地模拟数据）");
  }, [append]);

  useEffect(() => {
    setSlot("mode", modeMap[mode] ?? 0);
  }, [mode, setSlot]);

  useEffect(() => {
    setSlot("linear-speed", linearSpeed);
  }, [linearSpeed, setSlot]);

  useEffect(() => {
    setSlot("angular-speed", angularSpeed);
  }, [angularSpeed, setSlot]);

  useEffect(() => {
    setSlot("forward-live", forwardLive.toFixed(2));
    setSlot("turn-live", turnLive.toFixed(2));
  }, [forwardLive, turnLive, setSlot]);

  // 使用 useRef 存储速度数据，供后端实时获取
  const speedDataRef = useRef({ linearSpeed: 40, angularSpeed: 30 });

  // 更新速度数据引用
  useEffect(() => {
    speedDataRef.current = {
      linearSpeed: linearSpeed,
      angularSpeed: angularSpeed,
      linearSpeedPercent: linearSpeed,
      angularSpeedPercent: angularSpeed,
    };
  }, [linearSpeed, angularSpeed]);

  // 获取速度数据供后端使用
  // 返回格式: { linearSpeed: number, angularSpeed: number, linearSpeedPercent: number, angularSpeedPercent: number }
  const getSpeedData = () => {
    return { ...speedDataRef.current };
  };

  // 将获取函数暴露到 window 对象，方便后端调用
  // 使用方式：
  // 1. window.getRobotSpeedData() - 获取当前速度数据（返回副本）
  // 2. window.getRobotSpeedDataSync() - 同步获取速度数据（返回引用，性能更好）
  useEffect(() => {
    window.getRobotSpeedData = getSpeedData;
    window.getRobotSpeedDataSync = () => speedDataRef.current;
    return () => {
      delete window.getRobotSpeedData;
      delete window.getRobotSpeedDataSync;
    };
  }, []);

  const headingText = useMemo(() => {
    const dirs = ["东", "南", "西", "北"];
    const dirIdx = Math.round(telemetry.heading / 90) % 4;
    return `${telemetry.heading.toFixed(0)}° ${dirs[dirIdx]}`;
  }, [telemetry.heading]);

  useEffect(() => {
    const joystick = joystickRef.current;
    const handle = joystickHandleRef.current;
    if (!joystick || !handle) return;

    let centerX = 0;
    let centerY = 0;
    let maxRadius = 0;
    let lastLogTime = 0;

    const updateCenter = () => {
      const rect = joystick.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      centerY = rect.top + rect.height / 2;
      maxRadius = rect.width / 2 - 30;
    };

    updateCenter();
    window.addEventListener("resize", updateCenter);

    const clampMove = (clientX, clientY) => {
      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const clamped = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      const x = Math.cos(angle) * clamped;
      const y = Math.sin(angle) * clamped;
      handle.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
      const forward = -y / maxRadius;
      const turn = x / maxRadius;
      setForwardLive(forward);
      setTurnLive(turn);
      
      // 限制日志频率，避免过多日志影响性能
      const now = Date.now();
      if (now - lastLogTime > 200) {
        appendRef.current("cmd", `摇杆：前进=${forward.toFixed(2)}，转向=${turn.toFixed(2)}（模拟）`);
        lastLogTime = now;
      }
    };

    const onMouseDown = (e) => {
      if (isTouchRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      draggingRef.current = true;
      handle.style.cursor = "grabbing";
      updateCenter();
      clampMove(e.clientX, e.clientY);
    };

    const onTouchStart = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isTouchRef.current = true;
      draggingRef.current = true;
      const touch = e.touches[0];
      updateCenter();
      clampMove(touch.clientX, touch.clientY);
    };

    const onMouseMove = (e) => {
      if (!draggingRef.current || isTouchRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      clampMove(e.clientX, e.clientY);
    };

    const onTouchMove = (e) => {
      if (!draggingRef.current || !isTouchRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.touches.length > 0) {
        const touch = e.touches[0];
        clampMove(touch.clientX, touch.clientY);
      }
    };

    const onMouseUp = (e) => {
      if (!draggingRef.current || isTouchRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      draggingRef.current = false;
      isTouchRef.current = false;
      handle.style.cursor = "grab";
      handle.style.transform = "translate(-50%, -50%)";
      setForwardLive(0);
      setTurnLive(0);
      appendRef.current("cmd", "摇杆松开，停止模拟运动指令。");
    };

    const onTouchEnd = (e) => {
      if (!draggingRef.current || !isTouchRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      draggingRef.current = false;
      isTouchRef.current = false;
      handle.style.transform = "translate(-50%, -50%)";
      setForwardLive(0);
      setTurnLive(0);
      appendRef.current("cmd", "摇杆松开，停止模拟运动指令。");
    };

    const onTouchCancel = (e) => {
      if (!draggingRef.current || !isTouchRef.current) return;
      e.preventDefault();
      draggingRef.current = false;
      isTouchRef.current = false;
      handle.style.transform = "translate(-50%, -50%)";
      setForwardLive(0);
      setTurnLive(0);
    };

    handle.addEventListener("mousedown", onMouseDown);
    handle.addEventListener("touchstart", onTouchStart, { passive: false });
    document.addEventListener("mousemove", onMouseMove, { passive: false });
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd);
    document.addEventListener("touchcancel", onTouchCancel);

    return () => {
      window.removeEventListener("resize", updateCenter);
      handle.removeEventListener("mousedown", onMouseDown);
      handle.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchCancel);
    };
  }, []);

  const handleCommand = (cmd) => {
    append("cmd", `发送运动指令：${cmd}（线速度=${linearSpeed}%，角速度=${angularSpeed}%）`);
    incSlot(cmd);
  };

  const handleTask = (task) => {
    const currentState = slots[task] ?? 0;
    const nextState = currentState === 1 ? 0 : 1;
    setSlot(task, nextState);
    append("task", `${nextState === 1 ? "开启" : "关闭"}农田任务：${task}`);
  };

  const toggleEstop = () => {
    const next = slots.estop === 1 ? 0 : 1;
    setSlot("estop", next);
    append("cmd", "紧急停止触发，所有运动命令将被中止（模拟）。");
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <div className="brand-logo">農</div>
          <div>
            <div className="brand-title">农业机器人控制中心</div>
            <div className="brand-subtitle">React 版 · 本地模拟</div>
          </div>
        </div>
        <div className="status-group">
          <div className="status-pill status-online">
            <span className="dot"></span> 通讯：<span>离线(模拟)</span>
          </div>
          <div className="status-pill">
            模式：
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="manual">手动驾驶</option>
              <option value="semi">半自动作业</option>
              <option value="auto">全自动巡航</option>
            </select>
            <span className="slot-number">{slots.mode ?? 0}</span>
          </div>
          <button className="btn btn-danger" onClick={toggleEstop}>
            紧急停止
            <span className="slot-number">{slots.estop ?? 0}</span>
          </button>
        </div>
      </header>

      <main className="app-main">
        <section className="panel panel-large">
          <div className="panel-header">
            <h2>机器人俯视图 · 祝融式六轮结构</h2>
            <span className="panel-tag">可视化布局</span>
          </div>
          <div className="rover-viewport">
            <div className="rover-body">
              <div className="video-container">
                <video
                  id="camera-video"
                  className="camera-video"
                  controls
                  autoPlay
                  muted
                  playsInline
                >
                  <source src="" type="video/mp4" />
                  您的浏览器不支持视频播放。
                </video>
                <div className="rover-mast">
                  <div className="sensor sensor-front">前置相机</div>
                </div>
              </div>
              <div className="rover-deck">
                <div className="deck-item deck-solar">太阳能板</div>
                <div className="deck-item deck-antenna">通讯天线</div>
                <div className="deck-item deck-payload">农作物监测模块</div>
              </div>
              <div className="rover-wheels">
                <div className="wheel-row">
                  <div 
                    className={`wheel left ${wheelStates["前左轮"] === 1 ? "wheel-active" : "wheel-inactive"}`}
                    style={{
                      background: wheelStates["前左轮"] === 1 
                        ? "linear-gradient(90deg, #00aaff, #00ffff)" 
                        : "linear-gradient(90deg, #151822, #2a2f3a)",
                      borderColor: wheelStates["前左轮"] === 1 
                        ? "rgba(0, 255, 255, 0.9)" 
                        : "rgba(91, 110, 157, 0.5)",
                      color: wheelStates["前左轮"] === 1 ? "#ffffff" : "#6b7a9f",
                      boxShadow: wheelStates["前左轮"] === 1 
                        ? "0 2px 8px rgba(0, 170, 255, 0.6), 0 0 12px rgba(0, 255, 255, 0.4), 0 0 0 1px rgba(0, 255, 255, 0.8)"
                        : "0 2px 6px rgba(0, 0, 0, 0.9), 0 0 0 1px rgba(91, 110, 157, 0.75)"
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const newState = wheelStates["前左轮"] === 1 ? 0 : 1;
                      setWheelStates(prev => ({ ...prev, "前左轮": newState }));
                      appendRef.current("cmd", `前左轮 ${newState === 1 ? "开启" : "关闭"}`);
                    }}
                  >
                    前左轮 <span className="wheel-status">{wheelStates["前左轮"]}</span>
                  </div>
                  <div 
                    className={`wheel right ${wheelStates["前右轮"] === 1 ? "wheel-active" : "wheel-inactive"}`}
                    style={{
                      background: wheelStates["前右轮"] === 1 
                        ? "linear-gradient(90deg, #00aaff, #00ffff)" 
                        : "linear-gradient(90deg, #151822, #2a2f3a)",
                      borderColor: wheelStates["前右轮"] === 1 
                        ? "rgba(0, 255, 255, 0.9)" 
                        : "rgba(91, 110, 157, 0.5)",
                      color: wheelStates["前右轮"] === 1 ? "#ffffff" : "#6b7a9f",
                      boxShadow: wheelStates["前右轮"] === 1 
                        ? "0 2px 8px rgba(0, 170, 255, 0.6), 0 0 12px rgba(0, 255, 255, 0.4), 0 0 0 1px rgba(0, 255, 255, 0.8)"
                        : "0 2px 6px rgba(0, 0, 0, 0.9), 0 0 0 1px rgba(91, 110, 157, 0.75)"
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const newState = wheelStates["前右轮"] === 1 ? 0 : 1;
                      setWheelStates(prev => ({ ...prev, "前右轮": newState }));
                      appendRef.current("cmd", `前右轮 ${newState === 1 ? "开启" : "关闭"}`);
                    }}
                  >
                    前右轮 <span className="wheel-status">{wheelStates["前右轮"]}</span>
                  </div>
                </div>
                <div className="wheel-row">
                  <div 
                    className={`wheel left ${wheelStates["中左轮"] === 1 ? "wheel-active" : "wheel-inactive"}`}
                    style={{
                      background: wheelStates["中左轮"] === 1 
                        ? "linear-gradient(90deg, #00aaff, #00ffff)" 
                        : "linear-gradient(90deg, #151822, #2a2f3a)",
                      borderColor: wheelStates["中左轮"] === 1 
                        ? "rgba(0, 255, 255, 0.9)" 
                        : "rgba(91, 110, 157, 0.5)",
                      color: wheelStates["中左轮"] === 1 ? "#ffffff" : "#6b7a9f",
                      boxShadow: wheelStates["中左轮"] === 1 
                        ? "0 2px 8px rgba(0, 170, 255, 0.6), 0 0 12px rgba(0, 255, 255, 0.4), 0 0 0 1px rgba(0, 255, 255, 0.8)"
                        : "0 2px 6px rgba(0, 0, 0, 0.9), 0 0 0 1px rgba(91, 110, 157, 0.75)"
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const newState = wheelStates["中左轮"] === 1 ? 0 : 1;
                      setWheelStates(prev => ({ ...prev, "中左轮": newState }));
                      appendRef.current("cmd", `中左轮 ${newState === 1 ? "开启" : "关闭"}`);
                    }}
                  >
                    中左轮 <span className="wheel-status">{wheelStates["中左轮"]}</span>
                  </div>
                  <div 
                    className={`wheel right ${wheelStates["中右轮"] === 1 ? "wheel-active" : "wheel-inactive"}`}
                    style={{
                      background: wheelStates["中右轮"] === 1 
                        ? "linear-gradient(90deg, #00aaff, #00ffff)" 
                        : "linear-gradient(90deg, #151822, #2a2f3a)",
                      borderColor: wheelStates["中右轮"] === 1 
                        ? "rgba(0, 255, 255, 0.9)" 
                        : "rgba(91, 110, 157, 0.5)",
                      color: wheelStates["中右轮"] === 1 ? "#ffffff" : "#6b7a9f",
                      boxShadow: wheelStates["中右轮"] === 1 
                        ? "0 2px 8px rgba(0, 170, 255, 0.6), 0 0 12px rgba(0, 255, 255, 0.4), 0 0 0 1px rgba(0, 255, 255, 0.8)"
                        : "0 2px 6px rgba(0, 0, 0, 0.9), 0 0 0 1px rgba(91, 110, 157, 0.75)"
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const newState = wheelStates["中右轮"] === 1 ? 0 : 1;
                      setWheelStates(prev => ({ ...prev, "中右轮": newState }));
                      appendRef.current("cmd", `中右轮 ${newState === 1 ? "开启" : "关闭"}`);
                    }}
                  >
                    中右轮 <span className="wheel-status">{wheelStates["中右轮"]}</span>
                  </div>
                </div>
                <div className="wheel-row">
                  <div 
                    className={`wheel left ${wheelStates["后左轮"] === 1 ? "wheel-active" : "wheel-inactive"}`}
                    style={{
                      background: wheelStates["后左轮"] === 1 
                        ? "linear-gradient(90deg, #00aaff, #00ffff)" 
                        : "linear-gradient(90deg, #151822, #2a2f3a)",
                      borderColor: wheelStates["后左轮"] === 1 
                        ? "rgba(0, 255, 255, 0.9)" 
                        : "rgba(91, 110, 157, 0.5)",
                      color: wheelStates["后左轮"] === 1 ? "#ffffff" : "#6b7a9f",
                      boxShadow: wheelStates["后左轮"] === 1 
                        ? "0 2px 8px rgba(0, 170, 255, 0.6), 0 0 12px rgba(0, 255, 255, 0.4), 0 0 0 1px rgba(0, 255, 255, 0.8)"
                        : "0 2px 6px rgba(0, 0, 0, 0.9), 0 0 0 1px rgba(91, 110, 157, 0.75)"
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const newState = wheelStates["后左轮"] === 1 ? 0 : 1;
                      setWheelStates(prev => ({ ...prev, "后左轮": newState }));
                      appendRef.current("cmd", `后左轮 ${newState === 1 ? "开启" : "关闭"}`);
                    }}
                  >
                    后左轮 <span className="wheel-status">{wheelStates["后左轮"]}</span>
                  </div>
                  <div 
                    className={`wheel right ${wheelStates["后右轮"] === 1 ? "wheel-active" : "wheel-inactive"}`}
                    style={{
                      background: wheelStates["后右轮"] === 1 
                        ? "linear-gradient(90deg, #00aaff, #00ffff)" 
                        : "linear-gradient(90deg, #151822, #2a2f3a)",
                      borderColor: wheelStates["后右轮"] === 1 
                        ? "rgba(0, 255, 255, 0.9)" 
                        : "rgba(91, 110, 157, 0.5)",
                      color: wheelStates["后右轮"] === 1 ? "#ffffff" : "#6b7a9f",
                      boxShadow: wheelStates["后右轮"] === 1 
                        ? "0 2px 8px rgba(0, 170, 255, 0.6), 0 0 12px rgba(0, 255, 255, 0.4), 0 0 0 1px rgba(0, 255, 255, 0.8)"
                        : "0 2px 6px rgba(0, 0, 0, 0.9), 0 0 0 1px rgba(91, 110, 157, 0.75)"
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const newState = wheelStates["后右轮"] === 1 ? 0 : 1;
                      setWheelStates(prev => ({ ...prev, "后右轮": newState }));
                      appendRef.current("cmd", `后右轮 ${newState === 1 ? "开启" : "关闭"}`);
                    }}
                  >
                    后右轮 <span className="wheel-status">{wheelStates["后右轮"]}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="rover-ground">
              <div className="ground-grid"></div>
              <div className="heading-indicator">朝向：<span>{headingText}</span></div>
            </div>
          </div>
        </section>

        <section className="panel-group-vertical">
          <section className="panel">
            <div className="panel-header">
              <h2>运动控制</h2>
              <span className="panel-tag">Drive Control</span>
            </div>
            <div className="drive-control">
              <div className="joystick-area">
                <div id="joystick" ref={joystickRef} className="joystick">
                  <div ref={joystickHandleRef} className="joystick-handle"></div>
                </div>
                <div className="joystick-label">拖动模拟前进 / 后退 / 左右转</div>
                <div className="joystick-slots">
                  前进槽：
                  <span className="slot-number">{slots["forward-live"] ?? 0}</span>
                  ｜ 转向槽：
                  <span className="slot-number">{slots["turn-live"] ?? 0}</span>
                </div>
              </div>
              <div className="drive-buttons">
                {driveCommands.map((btn) => (
                  <button
                    key={btn.id}
                    className={`btn ${btn.kind === "primary" ? "btn-primary" : "btn-ghost"}`}
                    onClick={() => handleCommand(btn.id)}
                  >
                    {btn.label}
                    <span className="slot-number">{slots[btn.id] ?? 0}</span>
                  </button>
                ))}
              </div>
              <div className="slider-group">
                <label>
                  <span>线速度</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={linearSpeed}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      setLinearSpeed(value);
                    }}
                    onMouseUp={(e) => {
                      const value = Number(e.target.value);
                      appendRef.current("cmd", `线速度已更新：${value}%`);
                    }}
                    onTouchEnd={(e) => {
                      const value = Number(e.target.value);
                      appendRef.current("cmd", `线速度已更新：${value}%`);
                    }}
                  />
                  <span>{linearSpeed}%</span>
                </label>
                <label>
                  <span>角速度</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={angularSpeed}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      setAngularSpeed(value);
                    }}
                    onMouseUp={(e) => {
                      const value = Number(e.target.value);
                      appendRef.current("cmd", `角速度已更新：${value}%`);
                    }}
                    onTouchEnd={(e) => {
                      const value = Number(e.target.value);
                      appendRef.current("cmd", `角速度已更新：${value}%`);
                    }}
                  />
                  <span>{angularSpeed}%</span>
                </label>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>农田任务与执行器</h2>
              <span className="panel-tag">Payload Control</span>
            </div>
            <div className="task-control">
              <div className="task-buttons">
                {taskCommands.map((task) => {
                  const isActive = slots[task.id] === 1;
                  return (
                    <button
                      key={task.id}
                      className={`btn ${isActive ? "btn-primary" : "btn-ghost"}`}
                      onClick={() => handleTask(task.id)}
                    >
                      {task.label}
                      <span className="slot-number">{slots[task.id] ?? 0}</span>
                    </button>
                  );
                })}
              </div>
              <label className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={slots["auto-log"] === 1}
                  onChange={(e) => setSlot("auto-log", e.target.checked ? 1 : 0)}
                />
                自动记录作业轨迹 槽：
                <span className="slot-number">{slots["auto-log"] ?? 0}</span>
              </label>
              <textarea
                className="task-notes"
                placeholder="任务备注：例如当前作物品种、地块编号、特殊注意事项等……"
              ></textarea>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>遥测数据</h2>
              <span className="panel-tag">Telemetry</span>
            </div>
            <div className="telemetry-grid">
              <TelemetryItem label="电池电量" value={telemetry.battery.toFixed(0)} unit="%" bar />
              <TelemetryItem label="车速" value={telemetry.speed.toFixed(1)} unit=" km/h" />
              <TelemetryItem label="环境温度" value={telemetry.temperature.toFixed(1)} unit=" ℃" />
              <TelemetryItem label="空气湿度" value={telemetry.humidity.toFixed(0)} unit=" %RH" />
              <TelemetryItem label="土壤湿度" value={telemetry.soil.toFixed(0)} unit=" %" />
              <TelemetryItem label="GNSS 精度" value="±2.3" unit=" cm" />
            </div>
          </section>
        </section>

        <section className="panel panel-wide">
          <div className="panel-header">
            <h2>轨迹与农田示意图</h2>
            <span className="panel-tag">Field Map (模拟)</span>
          </div>
          <div className="map-area">
            <canvas id="map-canvas" ref={canvasRef}></canvas>
            <div className="map-legend">
              <div><span className="legend-box legend-path"></span> 机器人路径</div>
              <div><span className="legend-box legend-task"></span> 作业区域</div>
              <div><span className="legend-box legend-base"></span> 基站位置</div>
            </div>
          </div>
        </section>

        <section className="panel panel-log">
          <div className="panel-header">
            <h2>指令与事件日志（本地模拟）</h2>
            <button className="btn btn-ghost-sm" onClick={() => { clear(); append("sys", "日志已清空。"); }}>
              清空
              <span className="slot-number">{slots["clear-log"] ?? 0}</span>
            </button>
          </div>
          <div className="log-container">
            {logs.map((log, idx) => (
              <div key={idx} className="log-line">
                <span className="log-time">[{log.time}]</span>
                <span className={`log-tag log-tag-${log.type}`}>{log.type.toUpperCase()}</span>
                <span>{log.message}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="app-footer">
        <span>本页面为 React UI 演示，可在服务层对接真实机器人接口。</span>
        <span>设计参考：祝融号六轮布局 · 科技感控制台</span>
      </footer>
    </div>
  );
}

function TelemetryItem({ label, value, unit, bar = false }) {
  return (
    <div className="telemetry-item">
      <div className="telemetry-label">{label}</div>
      <div className="telemetry-value">
        <span>{value}</span>
        <span className="unit">{unit}</span>
      </div>
      {bar ? (
        <div className="telemetry-bar">
          <div className="telemetry-bar-fill" style={{ width: `${value}%` }}></div>
        </div>
      ) : null}
    </div>
  );
}
