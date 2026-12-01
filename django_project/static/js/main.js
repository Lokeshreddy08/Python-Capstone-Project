document.addEventListener('DOMContentLoaded', () => {
  // Auto-dismiss alerts after 5 seconds
  document.querySelectorAll('.alert-dismissible').forEach((alertEl) => {
    setTimeout(() => {
      alertEl.classList.remove('show');
    }, 5000);
  });

  // Live preview for uploaded food photo
  const imageInput = document.querySelector('input[type="file"][name="image"]');
  const previewEl = document.getElementById('food-image-preview');
  if (imageInput && previewEl) {
    imageInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        previewEl.src = URL.createObjectURL(file);
        previewEl.classList.remove('d-none');
      }
    });
  }
});
