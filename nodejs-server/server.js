const express = require('express');
const mqtt = require('mqtt');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Configuration
const PORT = 3000;
const MQTT_BROKER = 'mqtt://broker.hivemq.com';
const MQTT_TOPIC_SERVO = 'esp32/servo';
const MQTT_TOPIC_SERVO_FEEDBACK = 'esp32/servo/feedback';
const MQTT_TOPIC_SENSOR_DATA = 'esp32/sensors';
const MQTT_TOPIC_LCD_MODE = 'esp32/lcd/mode';
const MQTT_TOPIC_LCD_FEEDBACK = 'esp32/lcd/feedback';

// Middleware
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// MQTT Client Setup
const mqttClient = mqtt.connect(MQTT_BROKER);

mqttClient.on('connect', () => {
    console.log('✅ Connected to MQTT Broker:', MQTT_BROKER);
    
    // Subscribe to topics
    mqttClient.subscribe([
        MQTT_TOPIC_SERVO_FEEDBACK,
        MQTT_TOPIC_SENSOR_DATA,
        MQTT_TOPIC_LCD_FEEDBACK
    ], (err) => {
        if (!err) {
            console.log('📡 Subscribed to all topics');
        }
    });
});

mqttClient.on('message', (topic, message) => {
    const msg = message.toString();
    console.log(`📩 Received from ${topic}: ${msg}`);
    
    // Handle servo feedback
    if (topic === MQTT_TOPIC_SERVO_FEEDBACK) {
        io.emit('servo-feedback', {
            angle: parseInt(msg),
            timestamp: new Date().toLocaleString()
        });
    }
    
    // Handle sensor data
    if (topic === MQTT_TOPIC_SENSOR_DATA) {
        try {
            const sensorData = JSON.parse(msg);
            io.emit('sensor-data', {
                temperature: sensorData.temperature,
                humidity: sensorData.humidity,
                pressure: sensorData.pressure,
                servo: sensorData.servo,
                timestamp: new Date().toLocaleString()
            });
        } catch (e) {
            console.error('Error parsing sensor data:', e);
        }
    }
    
    // Handle LCD feedback
    if (topic === MQTT_TOPIC_LCD_FEEDBACK) {
        io.emit('lcd-feedback', {
            mode: msg,
            timestamp: new Date().toLocaleString()
        });
    }
});

mqttClient.on('error', (err) => {
    console.error('❌ MQTT Error:', err);
});

// Routes
app.get('/', (req, res) => {
    res.render('index');
});

// Socket.IO connection
io.on('connection', (socket) => {
    console.log('🔌 Client connected:', socket.id);
    
    // Handle servo control
    socket.on('control-servo', (angle) => {
        console.log(`🎛️  Moving servo to: ${angle}°`);
        mqttClient.publish(MQTT_TOPIC_SERVO, angle.toString());
        io.emit('status-update', `Servo moving to ${angle}°`);
    });
    
    // Handle LCD mode change
    socket.on('change-lcd-mode', (mode) => {
        console.log(`📺 Changing LCD mode to: ${mode}`);
        mqttClient.publish(MQTT_TOPIC_LCD_MODE, mode);
        io.emit('status-update', `LCD mode changed to ${mode}`);
    });
    
    socket.on('disconnect', () => {
        console.log('🔌 Client disconnected:', socket.id);
    });
});

// Start server
server.listen(PORT, () => {
    console.log('=================================');
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📡 MQTT Broker: ${MQTT_BROKER}`);
    console.log('=================================');
});