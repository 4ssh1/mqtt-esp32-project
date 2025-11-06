const socket = io();

let messageCount = 0;
let currentServoAngle = 90;
let isDragging = false;

// Initialize servo controls
document.addEventListener('DOMContentLoaded', () => {
    initializeCircularSlider();
    initializeLinearSlider();
    updateServoDisplay(90);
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
        angle = angle + 90; // Adjust so 0° is at top
        
        if (angle < 0) angle += 360;
        
        // Map 0-360 to 0-180 (half circle)
        if (angle > 180) {
            return 0; // Wrap around
        }
        
        return Math.round(angle);
    };
    
    const updateKnobPosition = (angle) => {
        const radius = 80;
        const centerX = 100;
        const centerY = 100;
        
        // Convert angle to radians, -90 to start from top
        const rad = ((angle - 90) * Math.PI) / 180;
        
        const x = centerX + radius * Math.cos(rad);
        const y = centerY + radius * Math.sin(rad);
        
        knob.setAttribute('cx', x);
        knob.setAttribute('cy', y);
        
        updateProgressArc(angle);
    };
    
    const updateProgressArc = (angle) => {
        const progressArc = document.getElementById('progress-arc');
        const radius = 80;
        const centerX = 100;
        const centerY = 100;
        
        const startAngle = -90; // Start from top
        const endAngle = startAngle + angle;
        
        const start = polarToCartesian(centerX, centerY, radius, endAngle);
        const end = polarToCartesian(centerX, centerY, radius, startAngle);
        
        const largeArcFlag = angle > 180 ? 1 : 0;
        
        const d = [
            'M', start.x, start.y,
            'A', radius, radius, 0, largeArcFlag, 0, end.x, end.y
        ].join(' ');
        
        progressArc.setAttribute('d', d);
    };
    
    const polarToCartesian = (centerX, centerY, radius, angleInDegrees) => {
        const angleInRadians = (angleInDegrees * Math.PI) / 180.0;
        return {
            x: centerX + (radius * Math.cos(angleInRadians)),
            y: centerY + (radius * Math.sin(angleInRadians))
        };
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
    
    // Initialize position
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

// Update all servo displays
function updateServoDisplay(angle) {
    currentServoAngle = angle;
    
    // Update angle display in gauge
    const angleDisplay = document.getElementById('angle-display');
    angleDisplay.textContent = angle + '°';
    
    // Update slider
    const slider = document.getElementById('angle-slider');
    slider.value = angle;
    document.getElementById('slider-value').textContent = angle + '°';
    
    // Update knob position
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

// Servo control functions
function setServoAngle(angle) {
    angle = Math.max(0, Math.min(180, angle));
    updateServoDisplay(angle);
    controlServo(angle);
}

function controlServo(angle) {
    socket.emit('control-servo', angle);
    addLog(`🎛️ Sending servo command: ${angle}°`);
}

// Handle servo feedback from ESP32
socket.on('servo-feedback', (data) => {
    addLog(`✅ Servo confirmed at: ${data.angle}°`);
    updateServoDisplay(data.angle);
});

// Handle incoming MQTT time messages
socket.on('mqtt-message', (data) => {
    messageCount++;
    
    const noData = document.querySelector('.no-data');
    if (noData) {
        noData.remove();
    }
    
    const messagesDiv = document.getElementById('messages');
    const messageElement = document.createElement('div');
    messageElement.className = 'message-item';
    messageElement.innerHTML = `
        <div class="message-time">⏰ ${data.message}</div>
        <div class="message-timestamp">Received at: ${data.timestamp}</div>
    `;
    
    messagesDiv.insertBefore(messageElement, messagesDiv.firstChild);
    
    while (messagesDiv.children.length > 10) {
        messagesDiv.removeChild(messagesDiv.lastChild);
    }
    
    addLog(`Message #${messageCount}: ${data.message}`);
});

// Handle status updates
socket.on('status-update', (status) => {
    const statusDiv = document.getElementById('status');
    statusDiv.innerHTML = `<p>✅ ${status}</p>`;
    addLog(status);
});

// Change interval function
function changeInterval(seconds) {
    socket.emit('change-interval', seconds);
    document.getElementById('current-interval').textContent = seconds;
    addLog(`⏱️ Interval changed to: ${seconds} seconds`);
}

// Add log entry
function addLog(message) {
    const consoleDiv = document.getElementById('console');
    const logEntry = document.createElement('p');
    logEntry.className = 'log-entry';
    const timestamp = new Date().toLocaleTimeString();
    logEntry.textContent = `[${timestamp}] ${message}`;
    
    consoleDiv.insertBefore(logEntry, consoleDiv.firstChild);
    
    while (consoleDiv.children.length > 20) {
        consoleDiv.removeChild(consoleDiv.lastChild);
    }
}

// Connection status
socket.on('connect', () => {
    addLog('✅ Connected to server');
});

socket.on('disconnect', () => {
    addLog('❌ Disconnected from server');
});

// Initialize
addLog('🎛️ Servo Dashboard initialized. Waiting for ESP32...');