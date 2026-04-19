document.addEventListener('DOMContentLoaded', () => {
    const terminalOutput = document.getElementById('terminal-output');
    const userInput = document.getElementById('user-input');

    const imageInput = document.getElementById('image-input');
    const uploadBtn = document.getElementById('upload-btn');
    const imagePreviewContainer = document.getElementById('image-preview-container');
    const imagePreview = document.getElementById('image-preview');
    const removeImageBtn = document.getElementById('remove-image');
    
    // Location variables
    const locationBtn = document.getElementById('location-btn');
    const locationPreviewContainer = document.getElementById('location-preview-container');
    const removeLocationBtn = document.getElementById('remove-location');

    // Camera variables
    const video = document.getElementById('camera-feed');
    const canvas = document.getElementById('camera-canvas');
    const toggleCameraBtn = document.getElementById('toggle-camera');
    const cameraStatus = document.getElementById('camera-status');
    let cameraStream = null;

    // Audio Variables (Native Gemini Audio)
    const micBtn = document.getElementById('mic-btn');
    const audioToggleBtn = document.getElementById('audio-toggle');
    let isAudioOutputEnabled = true;
    let isRecording = false;
    let mediaRecorder = null;
    let audioChunks = [];
    let speechSynth = window.speechSynthesis;

    let sessionId = 'session_' + Math.random().toString(36).substr(2, 9);
    let selectedImage = null;
    let currentLocation = null;

    function addLog(text, type = 'system', imageUrl = null) {
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;

        const textDiv = document.createElement('div');
        if (type === 'user') {
            textDiv.textContent = `> YOU: ${text || (imageUrl ? '[Image]' : '')}`;
        } else if (type === 'model') {
            textDiv.textContent = `> MINDSTREAM: ${text}`;
        } else {
            textDiv.textContent = `> ${text}`;
        }
        entry.appendChild(textDiv);

        if (imageUrl) {
            const img = document.createElement('img');
            img.src = imageUrl;
            entry.appendChild(img);
        }

        terminalOutput.appendChild(entry);
        terminalOutput.scrollTop = terminalOutput.scrollHeight;
    }

    // --- Camera Logic ---
    async function initCamera() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                } 
            });
            video.srcObject = stream;
            cameraStream = stream;
            cameraStatus.textContent = 'ACTIVE';
            cameraStatus.classList.add('active');
            toggleCameraBtn.textContent = 'TERMINATE_SENSOR';
            addLog('Visual sensor initialized. Neural linkage established.', 'system');
        } catch (err) {
            console.error("Camera error:", err);
            addLog(`CRITICAL: Visual sensor failed to initialize. (${err.message})`, 'system');
        }
    }

    function stopCamera() {
        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
            video.srcObject = null;
            cameraStream = null;
            cameraStatus.textContent = 'OFFLINE';
            cameraStatus.classList.remove('active');
            toggleCameraBtn.textContent = 'INITIALIZE_SENSOR';
            addLog('Visual sensor terminated. Offline.', 'system');
        }
    }

    toggleCameraBtn.addEventListener('click', () => {
        if (cameraStream) stopCamera();
        else initCamera();
    });

    async function captureFrame() {
        if (!cameraStream) return null;
        
        const context = canvas.getContext('2d');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        return new Promise((resolve) => {
            canvas.toBlob((blob) => {
                resolve(blob);
            }, 'image/jpeg', 0.8);
        });
    }

    // --- Native Audio In (MediaRecorder) ---
    async function startRecording() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];

            mediaRecorder.ondataavailable = (event) => {
                audioChunks.push(event.data);
            };

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
                const currentText = userInput.value; 
                addLog('Auditory data captured. Transmitting to Gemini...', 'system');
                sendMessage(currentText, null, audioBlob);
            };

            mediaRecorder.start();
            isRecording = true;
            micBtn.classList.add('recording');
            addLog('Gemini native ear active. Speak now...', 'system');
        } catch (err) {
            addLog(`AURAL_ERROR: ${err.message}`, 'system');
        }
    }

    function stopRecording() {
        if (mediaRecorder && isRecording) {
            mediaRecorder.stop();
            isRecording = false;
            micBtn.classList.remove('recording');
        }
    }

    micBtn.addEventListener('click', () => {
        if (isRecording) stopRecording();
        else startRecording();
    });

    // --- Audio Toggle (TTS) ---
    function cleanTextForSpeech(text) {
        return text
            .replace(/[*_#~`]/g, '') // Remove markdown symbols
            .replace(/\[.*?\]/g, '') // Remove [text in brackets]
            .replace(/\(.*?\)/g, '') // Remove (text in parentheses)
            .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '') // Remove emojis
            .trim();
    }

    function speak(text) {
        if (!isAudioOutputEnabled || !speechSynth) return;
        speechSynth.cancel();
        
        const cleanedText = cleanTextForSpeech(text);
        if (!cleanedText) return;

        const utterance = new SpeechSynthesisUtterance(cleanedText);
        const voices = speechSynth.getVoices();
        
        // Find a high-quality English voice
        const preferredVoice = voices.find(v => v.name.includes('Google') && v.lang.includes('en-US')) 
                            || voices.find(v => v.lang.includes('en-GB'))
                            || voices[0];
        
        if (preferredVoice) utterance.voice = preferredVoice;
        utterance.pitch = 0.95; // Slightly deeper for authority
        utterance.rate = 1.05; // Slightly faster for natural flow
        
        speechSynth.speak(utterance);
    }

    audioToggleBtn.addEventListener('click', () => {
        isAudioOutputEnabled = !isAudioOutputEnabled;
        audioToggleBtn.classList.toggle('muted', !isAudioOutputEnabled);
    });

    // --- Interaction Logic ---
    uploadBtn.addEventListener('click', () => {
        imageInput.click();
    });

    imageInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            selectedImage = file;
            const reader = new FileReader();
            reader.onload = (e) => {
                imagePreview.src = e.target.result;
                imagePreviewContainer.style.display = 'inline-block';
            };
            reader.readAsDataURL(file);
        }
    });

    removeImageBtn.addEventListener('click', () => {
        selectedImage = null;
        imageInput.value = '';
        imagePreviewContainer.style.display = 'none';
        imagePreview.src = '';
    });

    locationBtn.addEventListener('click', () => {
        if (!navigator.geolocation) {
            addLog("ERROR: Geolocation is not supported by your browser.", "system");
            return;
        }

        addLog("> Acquiring GPS signal...", "system");
        
        navigator.geolocation.getCurrentPosition(
            (position) => {
                currentLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                locationPreviewContainer.style.display = 'flex';
                addLog(`> GPS COORDINATES ACQUIRED: ${currentLocation.lat.toFixed(4)}, ${currentLocation.lng.toFixed(4)}`, "system");
            },
            (error) => {
                let msg = "Unknown error";
                if (error.code === error.PERMISSION_DENIED) msg = "Permission denied";
                else if (error.code === error.POSITION_UNAVAILABLE) msg = "Position unavailable";
                else if (error.code === error.TIMEOUT) msg = "Request timeout";
                addLog(`> GPS ERROR: ${msg}`, "system");
            }
        );
    });

    removeLocationBtn.addEventListener('click', () => {
        currentLocation = null;
        locationPreviewContainer.style.display = 'none';
    });

    async function sendMessage(message, overrideImage = null, overrideAudio = null) {
        const hasCamera = !!cameraStream;
        if (!message.trim() && !selectedImage && !currentLocation && !hasCamera && !overrideAudio) return;

        const currentMessage = message;
        let currentImage = overrideImage || selectedImage;
        let currentAudio = overrideAudio;
        const currentLoc = currentLocation;
        // Auto-capture from camera if active
        let liveSnapshot = null;
        if (hasCamera && !currentImage) {
            addLog("Processing visual data...", "system");
            liveSnapshot = await captureFrame();
            if (liveSnapshot) currentImage = liveSnapshot;
        }

        const imageUrl = currentImage ? (currentImage instanceof Blob ? URL.createObjectURL(currentImage) : null) : null;

        addLog(currentMessage || (currentAudio ? '[Audio Frequency Transmitted]' : (currentLoc ? '[Location Transmitted]' : (liveSnapshot ? '[Visual Snapshot]' : ''))), 'user', imageUrl);

        userInput.value = '';
        userInput.disabled = true;

        if (selectedImage) {
            selectedImage = null;
            imageInput.value = '';
            imagePreviewContainer.style.display = 'none';
            imagePreview.src = '';
        }
        if (currentLocation) {
            currentLocation = null;
            locationPreviewContainer.style.display = 'none';
        }

        try {
            const formData = new FormData();
            if (currentMessage) formData.append('message', currentMessage);
            formData.append('session_id', sessionId);
            
            if (currentImage) {
                const filename = (currentImage instanceof File) ? currentImage.name : 'live_capture.jpg';
                formData.append('image', currentImage, filename);
            }

            if (currentAudio) {
                formData.append('audio', currentAudio, 'voice_input.wav');
            }
            
            if (currentLoc) formData.append('location', JSON.stringify(currentLoc));

            const response = await fetch('/chat', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (data.error) {
                addLog(`ERROR: ${data.error}`, 'system');
            } else {
                addLog(data.response, 'model');
                speak(data.response);
            }
        } catch (error) {
            addLog(`CONNECTION ERROR: ${error.message}`, 'system');
        } finally {
            userInput.disabled = false;
            userInput.focus();
        }
    }

    userInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendMessage(userInput.value);
        }
    });

    userInput.focus();
});
