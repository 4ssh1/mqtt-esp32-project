#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <Adafruit_BME280.h>
#include <ESP32Servo.h>

// WiFi credentials - CHANGE THESE
const char* ssid = "The Garage 2.4G";
const char* password = "63219623082168309";
// MQTT Broker settings
const char* mqtt_server = "broker.hivemq.com";
const int mqtt_port = 1883;

// MQTT Topics
const char* topic_servo = "esp32/servo";
const char* topic_servo_feedback = "esp32/servo/feedback";
const char* topic_sensor_data = "esp32/sensors";
const char* topic_lcd_mode = "esp32/lcd/mode";
const char* topic_lcd_feedback = "esp32/lcd/feedback";

// I2C LCD (16x2 display) - Common I2C addresses: 0x27 or 0x3F
LiquidCrystal_I2C lcd(0x27, 16, 2);

// BME280 Sensor
Adafruit_BME280 bme;

// Servo
#define SERVO_PIN 18
Servo myServo;
int currentAngle = 90;

// LCD Display Mode
enum DisplayMode {
  DISPLAY_TEMP,
  DISPLAY_HUMIDITY,
  DISPLAY_SERVO,
  DISPLAY_ALL
};

DisplayMode currentMode = DISPLAY_ALL;
String modeNames[] = {"Temperature", "Humidity", "Servo Angle", "All Data"};

// Sensor readings
float temperature = 0;
float humidity = 0;
float pressure = 0;

// Timing
unsigned long lastSensorRead = 0;
unsigned long lastDisplayUpdate = 0;
unsigned long lastMQTTPublish = 0;
const long sensorInterval = 2000;      // Read sensors every 2 seconds
const long displayInterval = 1000;     // Update display every 1 second
const long mqttPublishInterval = 5000; // Publish to MQTT every 5 seconds

WiFiClient espClient;
PubSubClient client(espClient);

void setup() {
  Serial.begin(115200);
  
  Serial.println("\n\n=================================");
  Serial.println("ESP32 BME280 + LCD + Servo System");
  Serial.println("=================================\n");
  
  // Initialize I2C
  Wire.begin();
  
  // Initialize LCD
  lcd.init();
  lcd.backlight();
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("Initializing...");
  Serial.println("📺 LCD Initialized");
  
  // Initialize BME280
  if (!bme.begin(0x76)) {  // Try address 0x76 first
    Serial.println("⚠️  BME280 not found at 0x76, trying 0x77...");
    if (!bme.begin(0x77)) {  // Try address 0x77
      Serial.println("❌ Could not find BME280 sensor!");
      lcd.setCursor(0, 1);
      lcd.print("BME280 Error!");
      delay(2000);
    } else {
      Serial.println("✅ BME280 found at address 0x77");
    }
  } else {
    Serial.println("✅ BME280 found at address 0x76");
  }
  
  // Initialize Servo
  myServo.attach(SERVO_PIN);
  myServo.write(currentAngle);
  Serial.print("🎛️  Servo initialized at angle: ");
  Serial.println(currentAngle);
  
  // Connect to WiFi
  setup_wifi();
  
  // Set MQTT server
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
  
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("System Ready!");
  delay(1000);
  
  Serial.println("Setup complete!\n");
}

void setup_wifi() {
  delay(10);
  Serial.print("Connecting to WiFi: ");
  Serial.println(ssid);
  
  lcd.setCursor(0, 1);
  lcd.print("WiFi...");
  
  WiFi.begin(ssid, password);
  
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi connected!");
    Serial.print("IP address: ");
    Serial.println(WiFi.localIP());
    lcd.setCursor(0, 1);
    lcd.print("WiFi Connected!");
    delay(1000);
  } else {
    Serial.println("\n❌ WiFi connection failed!");
    lcd.setCursor(0, 1);
    lcd.print("WiFi Failed!");
  }
}

void callback(char* topic, byte* payload, unsigned int length) {
  Serial.print("📩 Message arrived [");
  Serial.print(topic);
  Serial.print("]: ");
  
  String message = "";
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.println(message);
  
  // Handle servo control
  if (String(topic) == topic_servo) {
    int angle = message.toInt();
    if (angle >= 0 && angle <= 180) {
      currentAngle = angle;
      myServo.write(currentAngle);
      Serial.print("🎛️  Servo moved to: ");
      Serial.print(currentAngle);
      Serial.println("°");
      
      // Send feedback
      String feedback = String(currentAngle);
      client.publish(topic_servo_feedback, feedback.c_str());
    }
  }
  
  // Handle LCD mode change
  if (String(topic) == topic_lcd_mode) {
    if (message == "temperature") {
      currentMode = DISPLAY_TEMP;
    } else if (message == "humidity") {
      currentMode = DISPLAY_HUMIDITY;
    } else if (message == "servo") {
      currentMode = DISPLAY_SERVO;
    } else if (message == "all") {
      currentMode = DISPLAY_ALL;
    }
    
    Serial.print("📺 LCD Mode changed to: ");
    Serial.println(modeNames[currentMode]);
    
    // Send feedback
    client.publish(topic_lcd_feedback, modeNames[currentMode].c_str());
    
    lcd.clear();
  }
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("Connecting to MQTT broker...");
    
    String clientId = "ESP32Client-";
    clientId += String(random(0xffff), HEX);
    
    if (client.connect(clientId.c_str())) {
      Serial.println(" ✅ Connected!");
      
      // Subscribe to topics
      client.subscribe(topic_servo);
      client.subscribe(topic_lcd_mode);
      Serial.println("📡 Subscribed to control topics");
      
      // Send initial values
      String feedback = String(currentAngle);
      client.publish(topic_servo_feedback, feedback.c_str());
      client.publish(topic_lcd_feedback, modeNames[currentMode].c_str());
      
    } else {
      Serial.print(" ❌ Failed, rc=");
      Serial.print(client.state());
      Serial.println(" Retrying in 5 seconds...");
      delay(5000);
    }
  }
}

void readSensors() {
  temperature = bme.readTemperature();
  humidity = bme.readHumidity();
  pressure = bme.readPressure() / 100.0F;  // Convert Pa to hPa
  
  Serial.println("📊 Sensor Readings:");
  Serial.print("   Temperature: ");
  Serial.print(temperature);
  Serial.println(" °C");
  Serial.print("   Humidity: ");
  Serial.print(humidity);
  Serial.println(" %");
  Serial.print("   Pressure: ");
  Serial.print(pressure);
  Serial.println(" hPa");
}

void publishSensorData() {
  // Create JSON-like string
  String sensorData = "{";
  sensorData += "\"temperature\":" + String(temperature, 1) + ",";
  sensorData += "\"humidity\":" + String(humidity, 1) + ",";
  sensorData += "\"pressure\":" + String(pressure, 1) + ",";
  sensorData += "\"servo\":" + String(currentAngle);
  sensorData += "}";
  
  if (client.publish(topic_sensor_data, sensorData.c_str())) {
    Serial.println("✅ Sensor data published to MQTT");
  } else {
    Serial.println("❌ Failed to publish sensor data");
  }
}

void updateDisplay() {
  lcd.clear();
  
  switch (currentMode) {
    case DISPLAY_TEMP:
      lcd.setCursor(0, 0);
      lcd.print("Temperature");
      lcd.setCursor(0, 1);
      lcd.print(temperature, 1);
      lcd.print(" ");
      lcd.write(0xDF);  // Degree symbol
      lcd.print("C");
      break;
      
    case DISPLAY_HUMIDITY:
      lcd.setCursor(0, 0);
      lcd.print("Humidity");
      lcd.setCursor(0, 1);
      lcd.print(humidity, 1);
      lcd.print(" %");
      break;
      
    case DISPLAY_SERVO:
      lcd.setCursor(0, 0);
      lcd.print("Servo Angle");
      lcd.setCursor(0, 1);
      lcd.print(currentAngle);
      lcd.print(" ");
      lcd.write(0xDF);  // Degree symbol
      break;
      
    case DISPLAY_ALL:
      lcd.setCursor(0, 0);
      lcd.print("T:");
      lcd.print(temperature, 1);
      lcd.write(0xDF);
      lcd.print("C H:");
      lcd.print(humidity, 0);
      lcd.print("%");
      
      lcd.setCursor(0, 1);
      lcd.print("Servo: ");
      lcd.print(currentAngle);
      lcd.write(0xDF);
      break;
  }
}

void loop() {
  // Reconnect if connection lost
  if (!client.connected()) {
    reconnect();
  }
  client.loop();
  
  unsigned long now = millis();
  
  // Read sensors periodically
  if (now - lastSensorRead > sensorInterval) {
    lastSensorRead = now;
    readSensors();
  }
  
  // Update display periodically
  if (now - lastDisplayUpdate > displayInterval) {
    lastDisplayUpdate = now;
    updateDisplay();
  }
  
  // Publish to MQTT periodically
  if (now - lastMQTTPublish > mqttPublishInterval) {
    lastMQTTPublish = now;
    publishSensorData();
  }
}