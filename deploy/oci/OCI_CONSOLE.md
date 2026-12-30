# Oracle Cloud Console — manual steps

1. Sign in and note **home region** (avoid Chuncheon for A1 Always Free).
2. **Networking → VCN wizard** — VCN `10.0.0.0/16`, public subnet, internet gateway.
3. **Security list** — ingress: TCP 22 from your IP; TCP 80 and 443 from `0.0.0.0/0`; no 3306.
4. **Compute → Instances → Create** — shape `VM.Standard.A1.Flex`, 2 OCPU, 12 GB RAM, Ubuntu 24.04 Minimal aarch64, 100 GB boot volume, your SSH public key, assign public IPv4.
5. If **Out of host capacity** — change availability domain or retry later.
6. SSH: `ssh ubuntu@<public-ip>` then clone repo and run `sudo bash deploy/oci/bootstrap.sh` with `ODAY_ADMIN_SSH_CIDR=<your-ip>/32`.
7. After go-live, to scale: **Upgrade to Pay As You Go** (when approved) → **Instance → Edit shape** → 4 OCPU / 16 GB → save (reboot).
8. Set **compartment quotas** before PAYG if you want a spend cap.