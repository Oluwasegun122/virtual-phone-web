package com.vatural.camera;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.media.Image;
import android.media.ImageReader;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.Comparator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public final class MainActivity extends Activity implements SurfaceHolder.Callback {
    private static final int CAMERA_PERMISSION_REQUEST = 41;

    private EditText tokenInput;
    private EditText endpointInput;
    private TextView status;
    private Button toggle;
    private SurfaceView preview;
    private HandlerThread cameraThread;
    private Handler cameraHandler;
    private CameraDevice camera;
    private CameraCaptureSession captureSession;
    private ImageReader imageReader;
    private boolean cameraOpening;
    private ExecutorService networkExecutor;
    private final AtomicBoolean uploadInFlight = new AtomicBoolean(false);
    private volatile boolean streaming;
    private volatile long lastUploadAt;
    private String token;
    private String frameEndpoint;
    private String stopEndpoint;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        networkExecutor = Executors.newSingleThreadExecutor();
        buildInterface();
        preview.getHolder().addCallback(this);
    }

    private void requestStillFrame(CameraCharacteristics characteristics) {
        if (!streaming || camera == null || captureSession == null || imageReader == null) return;
        try {
            CaptureRequest.Builder still = camera.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
            still.addTarget(imageReader.getSurface());
            still.set(CaptureRequest.JPEG_QUALITY, (byte) 70);
            Integer orientation = characteristics.get(CameraCharacteristics.SENSOR_ORIENTATION);
            if (orientation != null) still.set(CaptureRequest.JPEG_ORIENTATION, orientation);
            captureSession.capture(still.build(), new CameraCaptureSession.CaptureCallback() {
                @Override
                public void onCaptureCompleted(CameraCaptureSession session,
                                               CaptureRequest request,
                                               android.hardware.camera2.TotalCaptureResult result) {
                    if (streaming && cameraHandler != null) {
                        cameraHandler.postDelayed(() -> requestStillFrame(characteristics), 500);
                    }
                }
            }, cameraHandler);
        } catch (CameraAccessException error) {
            runOnUiThread(() -> {
                status.setText("Camera capture stopped; check device camera availability.");
                stopSession(false);
            });
        }
    }

    private void buildInterface() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(24, 24, 24, 24);
        root.setBackgroundColor(0xfff3f5f9);

        TextView title = new TextView(this);
        title.setText("Vatural Camera Bridge");
        title.setTextSize(24);
        title.setTextColor(0xff172033);
        root.addView(title);

        TextView consent = new TextView(this);
        consent.setText("Camera is used only while this app is open. Frames go to the upload address you enter and are held in memory only. Use HTTPS for cloud pairing; local USB pairing uses loopback.");
        consent.setTextColor(0xff344054);
        consent.setPadding(0, 12, 0, 16);
        root.addView(consent);

        tokenInput = new EditText(this);
        tokenInput.setSingleLine(true);
        tokenInput.setHint("Paste one-time pairing token from dashboard");
        tokenInput.setTextSize(13);
        root.addView(tokenInput, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        endpointInput = new EditText(this);
        endpointInput.setSingleLine(true);
        endpointInput.setInputType(android.text.InputType.TYPE_CLASS_TEXT |
                android.text.InputType.TYPE_TEXT_VARIATION_URI);
        endpointInput.setHint("Paste camera upload URL from dashboard");
        endpointInput.setTextSize(13);
        root.addView(endpointInput, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        toggle = new Button(this);
        toggle.setText("Start camera preview");
        root.addView(toggle);
        toggle.setOnClickListener(view -> {
            if (streaming) {
                stopSession(true);
            } else {
                beginSession();
            }
            cameraOpening = false;
        });

        status = new TextView(this);
        status.setText("Camera is stopped.");
        status.setTextColor(0xff344054);
        status.setPadding(0, 12, 0, 12);
        root.addView(status);

        preview = new SurfaceView(this);
        root.addView(preview, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
    }

    private void beginSession() {
        token = tokenInput.getText().toString().trim();
        if (!token.matches("[a-f0-9]{64}")) {
            status.setText("Enter the 64-character pairing token shown by the dashboard.");
            return;
        }
        frameEndpoint = endpointInput.getText().toString().trim();
        if (!isAllowedEndpoint(frameEndpoint)) {
            status.setText("Enter the HTTPS camera upload URL shown by the dashboard.");
            return;
        }
        stopEndpoint = frameEndpoint.substring(0, frameEndpoint.length() - "frame".length()) + "stop";
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
            return;
        }
        streaming = true;
        toggle.setText("Stop camera preview");
        status.setText("Camera active. This app must remain in the foreground to stream.");
        openCameraWhenReady();
    }

    private void openCameraWhenReady() {
        if (streaming && preview.getHolder().getSurface().isValid()) {
            startCamera();
        }
    }

    private void startCamera() {
        if (cameraOpening || camera != null) return;
        cameraOpening = true;
        if (cameraThread == null) {
            cameraThread = new HandlerThread("VaturalCamera");
            cameraThread.start();
            cameraHandler = new Handler(cameraThread.getLooper());
        }
        try {
            CameraManager manager = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
            String cameraId = findBackCamera(manager);
            CameraCharacteristics characteristics = manager.getCameraCharacteristics(cameraId);
            Size size = chooseSize(characteristics);
            imageReader = ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.JPEG, 2);
            imageReader.setOnImageAvailableListener(reader -> uploadLatestFrame(reader), cameraHandler);
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                stopSession(false);
                return;
            }
            manager.openCamera(cameraId, new CameraDevice.StateCallback() {
                @Override
                public void onOpened(CameraDevice opened) {
                    cameraOpening = false;
                    if (!streaming) {
                        opened.close();
                        return;
                    }
                    camera = opened;
                    createCaptureSession(size, characteristics);
                }

                @Override
                public void onDisconnected(CameraDevice disconnected) {
                    cameraOpening = false;
                    disconnected.close();
                    camera = null;
                    runOnUiThread(() -> stopSession(false));
                }

                @Override
                public void onError(CameraDevice failed, int error) {
                    cameraOpening = false;
                    failed.close();
                    camera = null;
                    runOnUiThread(() -> {
                        status.setText("Camera error (" + error + "). Check camera access and retry.");
                        stopSession(false);
                    });
                }
            }, cameraHandler);
        } catch (Exception error) {
            cameraOpening = false;
            status.setText("Could not open the camera: " + error.getClass().getSimpleName());
            stopSession(false);
        }
    }

    private String findBackCamera(CameraManager manager) throws CameraAccessException {
        for (String id : manager.getCameraIdList()) {
            CameraCharacteristics characteristics = manager.getCameraCharacteristics(id);
            Integer lensFacing = characteristics.get(CameraCharacteristics.LENS_FACING);
            if (lensFacing != null && lensFacing == CameraCharacteristics.LENS_FACING_BACK) return id;
        }
        throw new IllegalStateException("No rear camera is available.");
    }

    private Size chooseSize(CameraCharacteristics characteristics) {
        android.hardware.camera2.params.StreamConfigurationMap map =
                characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        if (map == null) throw new IllegalStateException("Camera does not expose JPEG output.");
        return Arrays.stream(map.getOutputSizes(ImageFormat.JPEG))
                .filter(size -> size.getWidth() <= 640 && size.getHeight() <= 480)
                .min(Comparator.comparingInt(size -> Math.abs(size.getWidth() * size.getHeight() - 640 * 480)))
                .orElseGet(() -> Arrays.stream(map.getOutputSizes(ImageFormat.JPEG))
                        .min(Comparator.comparingInt(size -> size.getWidth() * size.getHeight()))
                        .orElseThrow(() -> new IllegalStateException("Camera has no JPEG output size.")));
    }

    private void createCaptureSession(Size size, CameraCharacteristics characteristics) {
        try {
            Surface cameraSurface = preview.getHolder().getSurface();
            camera.createCaptureSession(Arrays.asList(cameraSurface, imageReader.getSurface()),
                    new CameraCaptureSession.StateCallback() {
                        @Override
                        public void onConfigured(CameraCaptureSession configured) {
                            if (!streaming) {
                                configured.close();
                                return;
                            }
                            captureSession = configured;
                            try {
                                CaptureRequest.Builder request = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                request.addTarget(cameraSurface);
                                Range<Integer> fps = chooseFpsRange(characteristics);
                                if (fps != null) request.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, fps);
                                configured.setRepeatingRequest(request.build(), null, cameraHandler);
                                requestStillFrame(characteristics);
                            } catch (CameraAccessException error) {
                                status.setText("Could not start camera capture.");
                                stopSession(false);
                            }
                        }

                        @Override
                        public void onConfigureFailed(CameraCaptureSession failed) {
                            status.setText("Camera preview setup failed.");
                            stopSession(false);
                        }
                    }, cameraHandler);
        } catch (CameraAccessException error) {
            status.setText("Could not configure camera outputs.");
            stopSession(false);
        }
    }

    private Range<Integer> chooseFpsRange(CameraCharacteristics characteristics) {
        Range<Integer>[] ranges = characteristics.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
        if (ranges == null) return null;
        return Arrays.stream(ranges)
                .filter(range -> range.getUpper() <= 5 && range.getLower() <= 2)
                .min(Comparator.comparingInt(range -> range.getUpper()))
                .orElse(null);
    }

    private void uploadLatestFrame(ImageReader reader) {
        Image frame = reader.acquireLatestImage();
        if (frame == null) return;
        try {
            long now = System.currentTimeMillis();
            if (!streaming || now - lastUploadAt < 500 || !uploadInFlight.compareAndSet(false, true)) return;
            lastUploadAt = now;
            ByteBuffer data = frame.getPlanes()[0].getBuffer();
            if (data.remaining() > 480 * 1024) {
                runOnUiThread(() -> status.setText("Camera frame exceeded the safe 480 KB limit and was skipped."));
                return;
            }
            byte[] jpeg = new byte[data.remaining()];
            data.get(jpeg);
            networkExecutor.execute(() -> {
                try {
                    sendFrame(jpeg);
                } catch (Exception error) {
                    runOnUiThread(() -> status.setText("Camera upload failed (" + error.getClass().getSimpleName() + ")."));
                } finally {
                    uploadInFlight.set(false);
                }
            });
        } finally {
            frame.close();
        }
    }

    private void sendFrame(byte[] jpeg) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(frameEndpoint).openConnection();
        try {
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(2000);
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(jpeg.length);
            connection.setRequestProperty("Content-Type", "image/jpeg");
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setRequestProperty("Cache-Control", "no-store");
            try (OutputStream output = connection.getOutputStream()) {
                output.write(jpeg);
            }
            int response = connection.getResponseCode();
            if (response != HttpURLConnection.HTTP_NO_CONTENT) {
                throw new IllegalStateException("The camera bridge returned HTTP " + response + ".");
            }
        } finally {
            connection.disconnect();
        }
    }

    private void stopSession(boolean tellHost) {
        boolean wasStreaming = streaming;
        streaming = false;
        if (captureSession != null) {
            captureSession.close();
            captureSession = null;
        }
        if (camera != null) {
            camera.close();
            camera = null;
        }
        if (imageReader != null) {
            imageReader.close();
            imageReader = null;
        }
        if (cameraThread != null) {
            cameraThread.quitSafely();
            cameraThread = null;
            cameraHandler = null;
        }
        toggle.setText("Start camera preview");
        if (!wasStreaming && !tellHost) return;
        status.setText("Camera is stopped.");
        if (tellHost && token != null && networkExecutor != null) {
            networkExecutor.execute(() -> {
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(stopEndpoint).openConnection();
                    connection.setRequestMethod("POST");
                    connection.setConnectTimeout(2000);
                    connection.setReadTimeout(2000);
                    connection.setRequestProperty("Authorization", "Bearer " + token);
                    connection.getResponseCode();
                } catch (Exception error) {
                    runOnUiThread(() -> status.setText(
                            "Host stop was not confirmed. Use Stop camera in the dashboard. (" +
                                    error.getClass().getSimpleName() + ")"));
                } finally {
                    if (connection != null) connection.disconnect();
                }

            });
        }
    }

    private boolean isAllowedEndpoint(String value) {
        try {
            URI uri = new URI(value);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            String path = uri.getPath();
            boolean secure = scheme != null && scheme.equalsIgnoreCase("https");
            boolean localLoopback = scheme != null && scheme.equalsIgnoreCase("http") &&
                    host != null && host.equals("127.0.0.1") && uri.getPort() == 3001;
            if ((!secure && !localLoopback) || host == null || uri.getUserInfo() != null ||
                    uri.getQuery() != null || uri.getFragment() != null) {
                return false;
            }
            return "/api/camera/frame".equals(path) || "/api/camera/companion/frame".equals(path);
        } catch (Exception error) {
            return false;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_PERMISSION_REQUEST && results.length > 0 &&
                results[0] == PackageManager.PERMISSION_GRANTED) {
            streaming = true;
            toggle.setText("Stop camera preview");
            openCameraWhenReady();
        } else if (requestCode == CAMERA_PERMISSION_REQUEST) {
            status.setText("Camera permission was denied. No frames are being captured.");
            stopSession(false);
        }
    }

    @Override
    protected void onPause() {
        stopSession(true);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (networkExecutor != null) networkExecutor.shutdown();
        super.onDestroy();
    }

    @Override
    public void surfaceCreated(SurfaceHolder holder) {
        openCameraWhenReady();
    }

    @Override
    public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
        if (streaming && camera == null) openCameraWhenReady();
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder holder) {
        if (streaming) stopSession(true);
    }
}
