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
const MQTT_TOPIC_TIME = 'esp32/time';
const MQTT_TOPIC_INTERVAL = 'esp32/interval';
const MQTT_TOPIC_SERVO = 'esp32/servo';
const MQTT_TOPIC_SERVO_FEEDBACK = 'esp32/servo/feedback';

// Middleware
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// MQTT Client Setup
const mqttClient = mqtt.connect(MQTT_BROKER);

mqttClient.on('connect', () => {
    console.log('✅ Connected to MQTT Broker:', MQTT_BROKER);
    
    // Subscribe to topics
    mqttClient.subscribe(MQTT_TOPIC_TIME, (err) => {
        if (!err) console.log(`📡 Subscribed to: ${MQTT_TOPIC_TIME}`);
    });
    
    mqttClient.subscribe(MQTT_TOPIC_SERVO_FEEDBACK, (err) => {
        if (!err) console.log(`📡 Subscribed to: ${MQTT_TOPIC_SERVO_FEEDBACK}`);
    });
});

mqttClient.on('message', (topic, message) => {
    const msg = message.toString();
    console.log(`📩 Received from ${topic}: ${msg}`);
    
    // Handle different topics
    if (topic === MQTT_TOPIC_TIME) {
        io.emit('mqtt-message', {
            topic: topic,
            message: msg,
            timestamp: new Date().toLocaleString()
        });
    } else if (topic === MQTT_TOPIC_SERVO_FEEDBACK) {
        io.emit('servo-feedback', {
            angle: parseInt(msg),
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
    
    // Handle interval change
    socket.on('change-interval', (interval) => {
        console.log(`⏱️  Changing interval to: ${interval} seconds`);
        mqttClient.publish(MQTT_TOPIC_INTERVAL, interval.toString());
        io.emit('status-update', `Interval changed to ${interval} seconds`);
    });
    
    // Handle servo control
    socket.on('control-servo', (angle) => {
        console.log(`🎛️  Moving servo to: ${angle}°`);
        mqttClient.publish(MQTT_TOPIC_SERVO, angle.toString());
        io.emit('status-update', `Servo moving to ${angle}°`);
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