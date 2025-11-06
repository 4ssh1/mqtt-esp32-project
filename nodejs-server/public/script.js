const socket = io();

let currentServoAngle = 90;
let isDragging = false;
let currentLCDMode = 'all';

// Chart data
let temperatureData = [];
let humidityData = [];
let timeLabels = [];
let dataChart;

// Initialize everything
document.addEventListener('DOMContentLoaded', () => {
    initializeCircularSlider();
    initializeLinearSlider();
    initializeChart();
    updateServoDisplay(90);
});

// Initialize Chart.js
function initializeChart() {
    const ctx = document.getElementById('dataChart').getContext('2d');
    dataChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: timeLabels,
            datasets: [
                {
                    label: 'Temperature (°C)',
                    data: temperatureData,
                    borderColor: '#e74c3c',
                    backgroundColor: 'rgba(231, 76, 60, 0.1)',
                    tension: 0.4,
                    yAxisID: 'y'
                },
                {
                    label: 'Humidity (%)',
                    data: humidityData,
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52, 152, 219, 0.1)',
                    tension: 0.4,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Temperature (°C)'
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Humidity (%)'
                    },
                    grid: {
                        drawOnChartArea: false,
                    }
                }
            }
        }
    });
}

// Update chart with new data
function updateChart(temp, humidity) {
    const time = new Date().toLocaleTimeString();
    
    timeLabels.push(time);
    temperatureData.push(temp);
    humidityData.push(humidity);
    
    // Keep only last 20 data points
    if (timeLabels.length > 20) {
        timeLabels.shift();
        temperatureData.shift();
        humidityData.shift();
    }
    
    dataChart.update();
}

// Handle sensor data from ESP32
socket.on('sensor-data', (data) => {
    // Update sensor values
    document.getElementById('temperature-value').textContent = data.temperature.toFixed(1) + ' °C';
    document.getElementById('humidity-value').textContent = data.humidity.toFixed(1) + ' %';
    document.getElementById('pressure-value').textContent = data.pressure.toFixed(1) + ' hPa';
    document.getElementById('sensor-timestamp').textContent = data.timestamp;
    
    // Update chart
    updateChart(data.temperature, data.humidity);
    
    // Update LCD preview based on current mode
    updateLCDPreview(data);
    
    addLog(`📊 Sensor update: ${data.temperature.toFixed(1)}°C, ${data.humidity.toFixed(1)}%`);
});

// Update LCD preview
function updateLCDPreview(data) {
    const line1 = document.getElementById('lcd-line-1');
    const line2 = document.getElementById('lcd-line-2');
    
    switch(currentLCDMode) {
        case 'temperature':
            line1.textContent = 'Temperature';
            line2.textContent = data.temperature.toFixed(1) + ' °C';
            break;
        case 'humidity':
            line1.textContent = 'Humidity';
            line2.textContent = data.humidity.toFixed(1) + ' %';
            break;
        case 'servo':
            line1.textContent = 'Servo Angle';
            line2.textContent = currentServoAngle + ' °';
            break;
        case 'all':
            line1.textContent = 'T:' + data.temperature.toFixed(1) + '°C H:' + data.humidity.toFixed(0) + '%';
            line2.textContent = 'Servo: ' + currentServoAngle + '°';
            break;
    }
}

// LCD Mode Control
function changeLCDMode(mode) {
    currentLCDMode = mode;
    socket.emit('change-lcd-mode', mode);
    
    // Update active button
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
    
    addLog(`📺 LCD mode changed to: ${mode}`);
}

// Handle LCD feedback
socket.on('lcd-feedback', (data) => {
    document.getElementById('current-lcd-mode').textContent = data.mode;
    addLog(`✅ LCD confirmed: ${data.mode}`);
});

// Circular slider (gauge) control
function initializeCircularSlider() {
    const knob = document.getElementById('knob');
    const svg = document.querySelector('.gauge');
    
    let isDragging = false;
    
    const getAngleFromEvent = (e) => {
        const rect = svg.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        const clientX = e.clientX || e.touches[0].clientX;
        const clientY = e.clientY || e.touches[0].clientY;
        
        const deltaX = clientX - centerX;
        const deltaY = clientY - centerY;
        
        let angle = Math.atan2(deltaY, deltaX) * (180 / Math.PI);
        angle = angle + 90;
        
        if (angle < 0) angle += 360;
        if (angle > 180) return 0;
        
        return Math.round(angle);
    };
    
    const handleMove = (e) => {
        if (!isDragging) return;
        e.preventDefault();
        
        let angle = getAngleFromEvent(e);
        angle = Math.max(0, Math.min(180, angle));
        
        setServoAngle(angle);
    };
    
    knob.addEventListener('mousedown', () => { isDragging = true; });
    knob.addEventListener('touchstart', () => { isDragging = true; });
    
    document.addEventListener('mousemove', handleMove);
    document.addEventListener('touchmove', handleMove);
    
    document.addEventListener('mouseup', () => { isDragging = false; });
    document.addEventListener('touchend', () => { isDragging = false; });
    
    updateKnobPosition(90);
}

// Linear slider control
function initializeLinearSlider() {
    const slider = document.getElementById('angle-slider');
    const sliderValue = document.getElementById('slider-value');
    
    slider.addEventListener('input', (e) => {
        const angle = parseInt(e.target.value);
        sliderValue.textContent = angle + '°';
        updateServoDisplay(angle);
    });
    
    slider.addEventListener('change', (e) => {
        const angle = parseInt(e.target.value);
        controlServo(angle);
    });
}

// Update servo display
function updateServoDisplay(angle) {
    currentServoAngle = angle;
    
    const angleDisplay = document.getElementById('angle-display');
    angleDisplay.textContent = angle + '°';
    
    const slider = document.getElementById('angle-slider');
    slider.value = angle;
    document.getElementById('slider-value').textContent = angle + '°';
    
    updateKnobPosition(angle);
}

function updateKnobPosition(angle) {
    const knob = document.getElementById('knob');
    const radius = 80;
    const centerX = 100;
    const centerY = 100;
    
    const rad = ((angle - 90) * Math.PI) / 180;
    const x = centerX + radius * Math.cos(rad);
    const y = centerY + radius * Math.sin(rad);
    
    knob.setAttribute('cx', x);
    knob.setAttribute('cy', y);
    
    updateProgressArc(angle);
}

function updateProgressArc(angle) {
    const progressArc = document.getElementById('progress-arc');
    const radius = 80;
    const centerX = 100;
    const centerY = 100;
    
    const startAngle = -90;
    const endAngle = startAngle + angle;
    
    const start = polarToCartesian(centerX, centerY, radius, endAngle);
    const end = polarToCartesian(centerX, centerY, radius, startAngle);
    
    const largeArcFlag = angle > 180 ? 1 : 0;
    
    const d = [
        'M', start.x, start.y,
        'A', radius, radius, 0, largeArcFlag, 0, end.x, end.y
    ].join(' ');
    
    progressArc.setAttribute('d', d);
}

function polarToCartesian(centerX, centerY, radius, angleInDegrees) {
    const angleInRadians = (angleInDegrees * Math.PI) / 180.0;
    return {
        x: centerX + (radius * Math.cos(angleInRadians)),
        y: centerY + (radius * Math.sin(angleInRadians))
    };
}

// Servo control
function setServoAngle(angle) {
    angle = Math.max(0, Math.min(180, angle));
    updateServoDisplay(angle);
    controlServo(angle);
}

function controlServo(angle) {
    socket.emit('control-servo', angle);
    addLog(`🎛️ Servo command sent: ${angle}°`);
}

// Handle servo feedback
socket.on('servo-feedback', (data) => {
    updateServoDisplay(data.angle);
    addLog(`✅ Servo confirmed at: ${data.angle}°`);
});

// Handle status updates
socket.on('status-update', (status) => {
    const statusDiv = document.getElementById('status');
    statusDiv.innerHTML = `<p>✅ ${status}</p>`;
    addLog(status);
});

// Add log entry
function addLog(message) {
    const consoleDiv = document.getElementById('console');
    const logEntry = document.createElement('p');
    logEntry.className = 'log-entry';
    const timestamp = new Date().toLocaleTimeString();
    logEntry.textContent = `[${timestamp}] ${message}`;
    
    consoleDiv.insertBefore(logEntry, consoleDiv.firstChild);
    
    while (consoleDiv.children.length > 30) {
        consoleDiv.removeChild(consoleDiv.lastChild);
    }
}

// Connection status
socket.on('connect', () => {
    addLog('✅ Connected to server');
    document.getElementById('status').innerHTML = '<p>✅ Connected to ESP32</p>';
});

socket.on('disconnect', () => {
    addLog('❌ Disconnected from server');
    document.getElementById('status').innerHTML = '<p>❌ Disconnected from ESP32</p>';
});

// Initialize
addLog('🌡️ Environmental Dashboard initialized...');