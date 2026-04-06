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

    async function sendMessage(message) {
        if (!message.trim() && !selectedImage && !currentLocation) return;

        const currentMessage = message;
        const currentImage = selectedImage;
        const currentLoc = currentLocation;
        const imageUrl = currentImage ? URL.createObjectURL(currentImage) : null;

        addLog(currentMessage || (currentLoc ? '[Location Transmitted]' : ''), 'user', imageUrl);

        userInput.value = '';
        userInput.disabled = true;

        // Clear preview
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
            let response;
            if (currentImage || currentLoc) {
                // If there's an image OR if we want to send location as formData, 
                // we'll just use formData to make it solid if either is present.
                const formData = new FormData();
                if (currentMessage) formData.append('message', currentMessage);
                formData.append('session_id', sessionId);
                if (currentImage) formData.append('image', currentImage);
                if (currentLoc) formData.append('location', JSON.stringify(currentLoc));

                response = await fetch('/chat', {
                    method: 'POST',
                    body: formData
                });
            } else {
                response = await fetch('/chat', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        message: currentMessage,
                        session_id: sessionId,
                        location: currentLoc
                    })
                });
            }

            const data = await response.json();

            if (data.error) {
                addLog(`ERROR: ${data.error}`, 'system');
            } else {
                addLog(data.response, 'model');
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

    // Initial focus
    userInput.focus();
});
