<?php
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/PHPMailer/src/Exception.php';
require_once __DIR__ . '/PHPMailer/src/SMTP.php';
require_once __DIR__ . '/PHPMailer/src/PHPMailer.php';

function sendMessage(array $settings, string $subject, string $body, ?string $replyTo = null): bool
{
    try {
        $mail = new PHPMailer(true);
        $mail->isSMTP();
        $mail->CharSet = PHPMailer::CHARSET_UTF8;
        $mail->SMTPAuth = true;
        $mail->Timeout = 12;
        $mail->Host = $settings['host'];
        $mail->Port = $settings['port'];
        $mail->SMTPSecure = $mail->Port === 465 ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
        $mail->SMTPOptions = ['ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
            'allow_self_signed' => false,
        ]];
        $mail->Username = $settings['sender'];
        $mail->Password = $settings['password'];
        $mail->setFrom($settings['sender']);
        $mail->addAddress($settings['recipient']);
        if ($replyTo !== null) {
            $mail->addReplyTo($replyTo);
        }
        $mail->Subject = $subject;
        $mail->Body = '<div style="font:16px/1.5 sans-serif;white-space:pre-wrap">' .
            htmlspecialchars($body, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '</div>';
        $mail->AltBody = $body;
        $mail->isHTML();
        return $mail->send();
    } catch (Throwable) {
        error_log('Landing: error al enviar por SMTP.');
        return false;
    }
}
