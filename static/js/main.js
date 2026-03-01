document.addEventListener('DOMContentLoaded', () => {
    const terminalOutput = document.getElementById('terminal-output');
    const userInput = document.getElementById('user-input');

    const imageInput = document.getElementById('image-input');
    const uploadBtn = document.getElementById('upload-btn');
    const imagePreviewContainer = document.getElementById('image-preview-container');
    const imagePreview = document.getElementById('image-preview');
    const removeImageBtn = document.getElementById('remove-image');

    let sessionId = 'session_' + Math.random().toString(36).substr(2, 9);
    let selectedImage = null;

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

    async function sendMessage(message) {
        if (!message.trim() && !selectedImage) return;

        const currentMessage = message;
        const currentImage = selectedImage;
        const imageUrl = currentImage ? URL.createObjectURL(currentImage) : null;

        addLog(currentMessage, 'user', imageUrl);

        userInput.value = '';
        userInput.disabled = true;

        // Clear preview
        if (selectedImage) {
            selectedImage = null;
            imageInput.value = '';
            imagePreviewContainer.style.display = 'none';
            imagePreview.src = '';
        }

        try {
            let response;
            if (currentImage) {
                const formData = new FormData();
                formData.append('message', currentMessage);
                formData.append('session_id', sessionId);
                formData.append('image', currentImage);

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
                        session_id: sessionId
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
