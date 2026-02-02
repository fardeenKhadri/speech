document.addEventListener('DOMContentLoaded', () => {
    const videoFeed = document.getElementById('video-feed');
    const canvas = document.getElementById('capture-canvas');
    const btnAnalyze = document.getElementById('btn-analyze');
    const btnRecord = document.getElementById('btn-record');
    const terminalOutput = document.getElementById('terminal-output');
    const micToggleVisual = document.getElementById('mic-toggle-visual');
    const waveformBars = document.querySelectorAll('.bar');

    let mediaRecorder;
    let audioChunks = [];
    let isRecording = false;
    let currentSessionId = null; // Store the active session

    // --- LOGGING ---
    function log(msg, type = 'system') {
        const div = document.createElement('div');
        div.className = `log-entry ${type}`;
        div.innerText = `> ${msg}`;
        terminalOutput.appendChild(div);
        terminalOutput.scrollTop = terminalOutput.scrollHeight;
    }

    // --- CAMERA SETUP ---
    async function startCamera() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            videoFeed.srcObject = stream;
            log("Visual Feed: ACQUIRED", 'system');
        } catch (err) {
            log("Visual Feed: ERROR - " + err.message, 'error');
        }
    }
    startCamera();

    // --- AUDIO UI ---
    function visualizeAudio(active) {
        if (!active) {
            waveformBars.forEach(bar => bar.style.height = '10px');
            return;
        }
        waveformBars.forEach(bar => {
            const h = Math.floor(Math.random() * 60) + 10;
            bar.style.height = `${h}px`;
        });
        requestAnimationFrame(() => {
            if (isRecording) visualizeAudio(true);
        });
    }

    // --- AUDIO RECORDING ---
    async function setupRecording() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            log("Audio Hardware: NOT DETECTED", 'error');
            return null;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) audioChunks.push(e.data);
            };

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                audioChunks = [];

                log("Processing Multimodal Input...", 'system');

                // AUTO-CAPTURE FRAME
                const context = canvas.getContext('2d');
                canvas.width = videoFeed.videoWidth;
                canvas.height = videoFeed.videoHeight;
                context.drawImage(videoFeed, 0, 0, canvas.width, canvas.height);

                canvas.toBlob(async (imageBlob) => {
                    const formData = new FormData();
                    formData.append('audio', audioBlob, 'recording.webm');
                    if (imageBlob) formData.append('image', imageBlob, 'capture.jpg');
                    if (currentSessionId) formData.append('session_id', currentSessionId);

                    try {
                        const response = await fetch('/transcribe', {
                            method: 'POST',
                            body: formData
                        });
                        const data = await response.json();

                        if (response.ok) {
                            if (!currentSessionId && data.session_id) currentSessionId = data.session_id;

                            log("Transcript: " + data.transcript, 'system');

                            if (data.image_url) {
                                // Update view with what was captured
                                const img = document.createElement('img');
                                img.src = data.image_url + '?t=' + Date.now(); // Cache bust
                                img.className = 'captured-frame-mini';
                                img.style.width = '120px';
                                img.style.display = 'block';
                                img.style.margin = '10px 0';
                                img.style.border = '1px solid var(--accent-cyan)';
                                terminalOutput.appendChild(img);
                            }

                            log(data.response, 'ai-msg');
                        } else {
                            log("Error: " + data.error, 'error');
                        }
                    } catch (err) {
                        log("Network Error", 'error');
                    }
                }, 'image/jpeg');
            };
            return true;
        } catch (err) {
            log("Audio Init Failed: " + err.message, 'error');
            return false;
        }
    }

    // --- API CALLS ---

    // 1. One-off Transcription (No Session)
    async function sendAudioForTranscription(blob) {
        const formData = new FormData();
        formData.append('audio', blob, 'recording.webm');

        try {
            const response = await fetch('/transcribe', {
                method: 'POST',
                body: formData
            });
            const data = await response.json();

            if (response.ok) {
                log("Transcript: " + data.transcript, 'system');
                log(data.response, 'ai-msg');
            } else {
                log("Error: " + data.error, 'error');
            }
        } catch (err) {
            log("Network Error", 'error');
        }
    }

    // 2. Start Multimodal Chat (New Session)
    async function startChatWithImage() {
        const context = canvas.getContext('2d');
        canvas.width = videoFeed.videoWidth;
        canvas.height = videoFeed.videoHeight;
        context.drawImage(videoFeed, 0, 0, canvas.width, canvas.height);

        log("Capturing Visual Data...", 'system');

        canvas.toBlob(async (imageBlob) => {
            const formData = new FormData();
            formData.append('image', imageBlob, 'capture.jpg');
            formData.append('prompt', "Analyze this view."); // Default prompt

            try {
                const response = await fetch('/start_chat', {
                    method: 'POST',
                    body: formData
                });
                const data = await response.json();

                if (response.ok) {
                    currentSessionId = data.session_id; // Set Session
                    log("Neural Link: ESTABLISHED (Session Active)", 'system');

                    if (data.image_url) {
                        const img = document.createElement('img');
                        img.src = data.image_url;
                        img.className = 'captured-frame';
                        img.style.width = '100%';
                        img.style.marginTop = '10px';
                        img.style.borderRadius = '4px';
                        img.style.border = '1px solid var(--accent-cyan)';
                        terminalOutput.appendChild(img);
                    }

                    log(data.response, 'ai-msg');
                } else {
                    log("Analysis Failed: " + data.error, 'error');
                }
            } catch (err) {
                log("Network Error: " + err.message, 'error');
            }
        }, 'image/jpeg');
    }

    // 3. Voice Chat (Existing Session)
    async function sendVoiceChat(audioBlob) {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'voice.webm');
        formData.append('session_id', currentSessionId);

        try {
            const response = await fetch('/chat_voice', {
                method: 'POST',
                body: formData
            });
            const data = await response.json();

            if (response.ok) {
                log("Response:", 'system');
                log(data.response, 'ai-msg');
            } else {
                log("Voice Error: " + data.error, 'error');
            }
        } catch (err) {
            log("Network Error", 'error');
        }
    }

    // --- HANDLERS ---

    btnRecord.addEventListener('click', async () => {
        if (!mediaRecorder) {
            const ready = await setupRecording();
            if (!ready) return;
        }

        if (isRecording) {
            mediaRecorder.stop();
            isRecording = false;
            btnRecord.classList.remove('recording');
            btnRecord.querySelector('.btn-content').innerText = "INIT_RECORDING";
        } else {
            audioChunks = [];
            mediaRecorder.start();
            isRecording = true;
            btnRecord.classList.add('recording');
            btnRecord.querySelector('.btn-content').innerText = "RECORDING...";
            visualizeAudio(true);
        }
    });

    // Analyze Btn -> Starts New Session
    btnAnalyze.addEventListener('click', () => {
        startChatWithImage();
    });
});
