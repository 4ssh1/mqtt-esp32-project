const socket = io();

let messageCount = 0;

// Handle incoming MQTT messages
socket.on('mqtt-message', (data) => {
    messageCount++;
    
    // Remove "no data" message
    const noData = document.querySelector('.no-data');
    if (noData) {
        noData.remove();
    }
    
    // Add new message to display
    const messagesDiv = document.getElementById('messages');
    const messageElement = document.createElement('div');
    messageElement.className = 'message-item';
    messageElement.innerHTML = `
        <div class="message-time">⏰ ${data.message}</div>
        <div class="message-timestamp">Received at: ${data.timestamp}</div>
    `;
    
    // Add to top
    messagesDiv.insertBefore(messageElement, messagesDiv.firstChild);
    
    // Keep only last 10 messages
    while (messagesDiv.children.length > 10) {
        messagesDiv.removeChild(messagesDiv.lastChild);
    }
    
    // Log to console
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
    addLog(`Sending interval change request: ${seconds} seconds`);
}

// Custom interval function
function changeCustomInterval() {
    const customInput = document.getElementById('custom-interval');
    const seconds = parseInt(customInput.value);
    
    if (seconds && seconds >= 1 && seconds <= 300) {
        changeInterval(seconds);
        customInput.value = '';
    } else {
        alert('Please enter a value between 1 and 300 seconds');
    }
}

// Add log entry
function addLog(message) {
    const consoleDiv = document.getElementById('console');
    const logEntry = document.createElement('p');
    logEntry.className = 'log-entry';
    const timestamp = new Date().toLocaleTimeString();
    logEntry.textContent = `[${timestamp}] ${message}`;
    
    consoleDiv.insertBefore(logEntry, consoleDiv.firstChild);
    
    // Keep only last 20 logs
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
addLog('Dashboard initialized. Waiting for ESP32 data...');