package com.mototalkie.intercom;

import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.asn1.x509.Extension;
import org.bouncycastle.asn1.x509.GeneralName;
import org.bouncycastle.asn1.x509.GeneralNames;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;

import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;

/**
 * Generates an in-memory self-signed RSA X.509 SSLContext with SANs for localhost and local LAN IPs,
 * enabling 100% offline HTTPS & WSS web UI serving cleanly on Wi-Fi / Hotspot / Wi-Fi Direct.
 */
public final class SslCertUtil {
    private static final String KEY_ALIAS = "mototalkie_ssl";
    private static final char[] KEY_PASS = "mototalkie_local_ssl".toCharArray();
    private static SSLContext cachedContext;
    private static String cachedIp = "";

    private SslCertUtil() {}

    public static synchronized SSLContext getOrCreateSslContext(String localIp) throws Exception {
        String normIp = localIp == null ? "" : localIp.trim();
        if (cachedContext != null && (normIp.isEmpty() || normIp.equals(cachedIp))) {
            return cachedContext;
        }

        KeyPairGenerator keyGen = KeyPairGenerator.getInstance("RSA");
        keyGen.initialize(2048, new SecureRandom());
        KeyPair keyPair = keyGen.generateKeyPair();

        long now = System.currentTimeMillis();
        Date notBefore = new Date(now - 24L * 60L * 60L * 1000L);
        Date notAfter = new Date(now + 10L * 365L * 24L * 60L * 60L * 1000L);
        X500Name subject = new X500Name("CN=MotoTalkie, O=Moto Talkie Intercom, OU=Offline LAN Radio");
        BigInteger serial = new BigInteger(64, new SecureRandom());

        JcaX509v3CertificateBuilder builder = new JcaX509v3CertificateBuilder(
                subject, serial, notBefore, notAfter, subject, keyPair.getPublic());

        List<GeneralName> sans = new ArrayList<>();
        sans.add(new GeneralName(GeneralName.dNSName, "localhost"));
        sans.add(new GeneralName(GeneralName.dNSName, "mototalkie.local"));
        sans.add(new GeneralName(GeneralName.iPAddress, "127.0.0.1"));
        sans.add(new GeneralName(GeneralName.iPAddress, "192.168.43.1"));
        sans.add(new GeneralName(GeneralName.iPAddress, "192.168.49.1"));
        for (String ip : LanRadioService.getAllLanIpv4Addresses()) {
            try {
                if (!ip.isEmpty() && !"127.0.0.1".equals(ip)) {
                    sans.add(new GeneralName(GeneralName.iPAddress, ip));
                }
            } catch (Exception ignored) {}
        }
        if (!normIp.isEmpty() && !"127.0.0.1".equals(normIp)) {
            try {
                sans.add(new GeneralName(GeneralName.iPAddress, normIp));
            } catch (Exception ignored) {}
        }

        builder.addExtension(
                Extension.subjectAlternativeName,
                false,
                new GeneralNames(sans.toArray(new GeneralName[0])));

        ContentSigner signer = new JcaContentSignerBuilder("SHA256WithRSAEncryption")
                .build(keyPair.getPrivate());
        X509Certificate cert = new JcaX509CertificateConverter().getCertificate(builder.build(signer));

        KeyStore ks = KeyStore.getInstance("PKCS12");
        ks.load(null, null);
        ks.setKeyEntry(KEY_ALIAS, keyPair.getPrivate(), KEY_PASS, new X509Certificate[]{cert});

        KeyManagerFactory kmf = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        kmf.init(ks, KEY_PASS);

        SSLContext ctx = SSLContext.getInstance("TLS");
        ctx.init(kmf.getKeyManagers(), null, new SecureRandom());
        cachedContext = ctx;
        cachedIp = normIp;
        return ctx;
    }
}
